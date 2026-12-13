import { config } from '../config.js';
import type { CreatedInvoice, InvoiceStatus, PaymentsProvider } from './types.js';

/**
 * Real provider. UNTESTED against a live node: verify during spikes S1 to S4.
 *  - Invoices: JSON-RPC to the platform-run Fiber node (new_invoice, get_invoice).
 *  - Starter credit: a plain CKB transfer from the treasury key, built with CCC.
 * The Fiber docs list different invoice state names in different places (Paid/Settled/Received/Accepted),
 * so status mapping is deliberately conservative: only Paid or Settled count as paid.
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
        expiry: input.ttlSeconds,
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
    return 'open'; // Open, Received, Accepted: not confirmed yet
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
