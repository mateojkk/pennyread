import { randomBytes } from 'node:crypto';
import type { CreatedInvoice, DecodedInvoice, InvoiceStatus, PaymentsProvider } from './types.js';

interface MockInvoice {
  status: InvoiceStatus;
  expiresAtMs: number;
  invoice: string;
}

const MOCK_INVOICE = /^fibt-mock-(\d+)-([0-9a-f]{16})$/;

/** In-memory provider for development and tests. No network, no real payments. */
export class MockPayments implements PaymentsProvider {
  readonly name = 'mock';
  private invoices = new Map<string, MockInvoice>();
  /** Invoices the platform has paid out (payouts), keyed by invoice string. */
  readonly sent = new Map<string, { feeShannons: bigint }>();
  /** Test switch: make the next N payInvoice calls fail. */
  failNextPayments = 0;
  constructor(private autoPayMs = 0) {}

  async createInvoice(input: { amountShannons: bigint; description: string; ttlSeconds: number }): Promise<CreatedInvoice> {
    const paymentHash = '0x' + randomBytes(32).toString('hex');
    const invoice = `fibt-mock-${input.amountShannons}-${paymentHash.slice(2, 18)}`;
    const expiresAtMs = Date.now() + input.ttlSeconds * 1000;
    this.invoices.set(paymentHash, { status: 'open', expiresAtMs, invoice });
    if (this.autoPayMs > 0) setTimeout(() => this.markPaid(paymentHash), this.autoPayMs).unref();
    return { invoice, paymentHash, expiresAt: new Date(expiresAtMs).toISOString() };
  }

  async getInvoiceStatus(paymentHash: string): Promise<InvoiceStatus> {
    const inv = this.invoices.get(paymentHash);
    if (!inv) return 'cancelled';
    if (inv.status === 'open' && Date.now() > inv.expiresAtMs) inv.status = 'expired';
    return inv.status;
  }

  async sendStarterCredit(): Promise<{ txHash: string }> {
    return { txHash: '0xmock' + randomBytes(28).toString('hex') };
  }

  async decodeInvoice(invoice: string): Promise<DecodedInvoice> {
    const m = MOCK_INVOICE.exec(invoice);
    if (!m) throw new Error('Not a valid invoice');
    return { amountShannons: BigInt(m[1]), paymentHash: '0x' + m[2].padEnd(64, '0') };
  }

  async payInvoice(invoice: string): Promise<{ paymentHash: string; feeShannons: bigint }> {
    const decoded = await this.decodeInvoice(invoice);
    if (this.failNextPayments > 0) {
      this.failNextPayments--;
      throw new Error('mock payment failed');
    }
    // Like a real node: never send the same payment hash twice.
    if (this.sent.has(invoice)) throw new Error('already paid');
    this.sent.set(invoice, { feeShannons: 0n });
    return { paymentHash: decoded.paymentHash, feeShannons: 0n };
  }

  // Helpers for dev routes and tests
  markPaid(paymentHash: string): boolean {
    const inv = this.invoices.get(paymentHash);
    if (!inv || (inv.status !== 'open' && inv.status !== 'held')) return false;
    inv.status = 'paid';
    return true;
  }
  /** A payment that reached the node but is not settled yet (Fiber state Received). */
  markHeldByInvoice(invoice: string): boolean {
    for (const inv of this.invoices.values()) {
      if (inv.invoice === invoice && inv.status === 'open') {
        inv.status = 'held';
        return true;
      }
    }
    return false;
  }
  markPaidByInvoice(invoice: string): boolean {
    for (const [hash, inv] of this.invoices) if (inv.invoice === invoice) return this.markPaid(hash);
    return false;
  }
  forceExpire(paymentHash: string): void {
    const inv = this.invoices.get(paymentHash);
    if (inv) inv.status = 'expired';
  }
}
