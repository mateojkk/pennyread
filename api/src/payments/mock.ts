import { randomBytes } from 'node:crypto';
import type { CreatedInvoice, InvoiceStatus, PaymentsProvider } from './types.js';

interface MockInvoice {
  status: InvoiceStatus;
  expiresAtMs: number;
  invoice: string;
}

/** In-memory provider for development and tests. No network, no real payments. */
export class MockPayments implements PaymentsProvider {
  readonly name = 'mock';
  private invoices = new Map<string, MockInvoice>();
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

  // Helpers for dev routes and tests
  markPaid(paymentHash: string): boolean {
    const inv = this.invoices.get(paymentHash);
    if (!inv || inv.status !== 'open') return false;
    inv.status = 'paid';
    return true;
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
