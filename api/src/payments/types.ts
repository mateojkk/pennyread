export type InvoiceStatus = 'open' | 'paid' | 'expired' | 'cancelled';

export interface CreatedInvoice {
  invoice: string; // the text the payer pays
  paymentHash: string;
  expiresAt: string; // ISO
}

export interface PaymentsProvider {
  readonly name: string;
  createInvoice(input: { amountShannons: bigint; description: string; ttlSeconds: number }): Promise<CreatedInvoice>;
  getInvoiceStatus(paymentHash: string): Promise<InvoiceStatus>;
  sendStarterCredit(input: { ckbAddress: string; amountShannons: bigint }): Promise<{ txHash: string }>;
}
