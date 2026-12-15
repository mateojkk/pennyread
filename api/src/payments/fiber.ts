import { config } from '../config.js';
import type { CreatedInvoice, DecodedInvoice, InvoiceStatus, PaymentsProvider } from './types.js';

/**
 * Real provider. Checked against a live Fiber node (v0.11.0-rc2, Dec 14 2026): the response shapes of
 * new_invoice, get_invoice and parse_invoice, and the status names Open, Paid and Expired.
 * Still UNTESTED against a live node: send_payment and get_payment (payouts), and the CCC transfer.
 * All numbers in the Fiber JSON-RPC are hex strings, and the currency name is capitalised (Fibt).
 *  - Invoices: JSON-RPC to the platform-run Fiber node (new_invoice, get_invoice).
 *  - Starter credit: a plain CKB transfer from the treasury key, built with CCC.
 * The Fiber docs list different invoice state names in different places (Paid/Settled/Received/Accepted),
 * so status mapping is deliberately conservative: only Paid or Settled count as paid.
 * decodeInvoice (parse_invoice) and payInvoice (send_payment, get_payment) power publisher payouts. Also untested.
 */
export class FiberPayments implements PaymentsProvider {
  readonly name = 'fiber';

  private async rpc<T>(method: string, params: unknown[]): Promise<T> {
    const res = await fetch(config.fiberRpcUrl, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(config.fiberRpcToken ? { authorization: `Bearer ${config.fiberRpcToken}` } : {}),
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    });
    if (!res.ok) throw new Error(`Fiber RPC HTTP ${res.status}`);
    const json = (await res.json()) as { result?: T; error?: { message?: string } };
    if (json.error) throw new Error(`Fiber RPC ${method}: ${json.error.message ?? 'error'}`);
    return json.result as T;
  }

  async createInvoice(input: { amountShannons: bigint; description: string; ttlSeconds: number }): Promise<CreatedInvoice> {
    const result = await this.rpc<{
      invoice_address: string;
      invoice?: { data?: { payment_hash?: string } };
    }>('new_invoice', [
      {
        amount: '0x' + input.amountShannons.toString(16),
        currency: config.fiberCurrency,
        description: input.description,
        expiry: '0x' + input.ttlSeconds.toString(16),
      },
    ]);
    const paymentHash = result.invoice?.data?.payment_hash;
    if (!result.invoice_address || !paymentHash) {
      throw new Error('Unexpected new_invoice response shape. Check it against your node (spike S1).');
    }
    return {
      invoice: result.invoice_address,
      paymentHash,
      expiresAt: new Date(Date.now() + input.ttlSeconds * 1000).toISOString(),
    };
  }

  async getInvoiceStatus(paymentHash: string): Promise<InvoiceStatus> {
    const result = await this.rpc<{ status?: string }>('get_invoice', [{ payment_hash: paymentHash }]);
    const s = (result.status ?? '').toLowerCase();
    if (s === 'paid' || s === 'settled') return 'paid';
    if (s === 'cancelled' || s === 'canceled') return 'cancelled';
    if (s === 'expired') return 'expired';
    if (s === 'received' || s === 'accepted') return 'held'; // a payment arrived but is not settled yet
    return 'open';
  }

  async decodeInvoice(invoice: string): Promise<DecodedInvoice> {
    const r = await this.rpc<{ invoice?: { amount?: string; data?: { payment_hash?: string } } }>('parse_invoice', [{ invoice }]);
    const amount = r.invoice?.amount;
    const paymentHash = r.invoice?.data?.payment_hash;
    if (!amount || !paymentHash) throw new Error('Unexpected parse_invoice response shape. Check it against your node (spike S1).');
    return { amountShannons: BigInt(amount), paymentHash };
  }

  async payInvoice(invoice: string, opts?: { maxFeeShannons?: bigint }): Promise<{ paymentHash: string; feeShannons: bigint }> {
    const sent = await this.rpc<{ payment_hash: string }>('send_payment', [
      { invoice, ...(opts?.maxFeeShannons !== undefined ? { max_fee_amount: '0x' + opts.maxFeeShannons.toString(16) } : {}) },
    ]);
    // Payments settle asynchronously: poll the payment session until it succeeds or fails.
    for (let i = 0; i < 45; i++) {
      const p = await this.rpc<{ status?: string; fee?: string }>('get_payment', [{ payment_hash: sent.payment_hash }]);
      const status = (p.status ?? '').toLowerCase();
      if (status === 'success') return { paymentHash: sent.payment_hash, feeShannons: BigInt(p.fee ?? '0x0') };
      if (status === 'failed') throw new Error('Fiber payment failed');
      await new Promise((r) => setTimeout(r, 1000));
    }
    throw new Error('Fiber payment timed out');
  }

  async sendStarterCredit(input: { ckbAddress: string; amountShannons: bigint }): Promise<{ txHash: string }> {
    if (!config.treasuryPrivateKey) throw new Error('TREASURY_PRIVATE_KEY is not set');
    const { ccc } = await import('@ckb-ccc/core');
    const client = new ccc.ClientPublicTestnet();
    const signer = new ccc.SignerCkbPrivateKey(client, config.treasuryPrivateKey);
    const { script } = await ccc.Address.fromString(input.ckbAddress, client);
    const tx = ccc.Transaction.from({ outputs: [{ lock: script, capacity: input.amountShannons }] });
    await tx.completeInputsByCapacity(signer);
    await tx.completeFeeBy(signer, 1000);
    const txHash = await signer.sendTransaction(tx);
    return { txHash };
  }
}
