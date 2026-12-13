// 'held' means a payment has arrived at the node but is not settled yet (Fiber state Received).
// It is NOT paid, and callers must treat it as pending.
export type InvoiceStatus = 'open' | 'held' | 'paid' | 'expired' | 'cancelled';

export interface CreatedInvoice {
  invoice: string; // the text the payer pays
  paymentHash: string;
  expiresAt: string; // ISO
}

export interface DecodedInvoice {
  amountShannons: bigint;
  paymentHash: string;
}

export interface PaymentsProvider {
  readonly name: string;
  createInvoice(input: { amountShannons: bigint; description: string; ttlSeconds: number }): Promise<CreatedInvoice>;
  getInvoiceStatus(paymentHash: string): Promise<InvoiceStatus>;
  sendStarterCredit(input: { ckbAddress: string; amountShannons: bigint }): Promise<{ txHash: string }>;
  /** Read the amount and payment hash out of an invoice someone else created (used for payouts). */
  decodeInvoice(invoice: string): Promise<DecodedInvoice>;
  /** Pay an invoice from the platform node (used for publisher payouts). Throws if the payment fails. */
  payInvoice(invoice: string, opts?: { maxFeeShannons?: bigint }): Promise<{ paymentHash: string; feeShannons: bigint }>;
}
