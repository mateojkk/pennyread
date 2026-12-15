export interface Category {
  id: string;
  name: string;
  chatLabel: string;
}

export interface PieceSummary {
  id: string;
  title: string;
  categoryId: string;
  category: string;
  publisher: string;
  sectionCount: number;
  startingPrice: string; // shannons decimal string
}

export interface PieceSection {
  id: string;
  index: number;
  title: string;
  priceShannons: string;
  isFree: boolean;
  unlocked: boolean;
  body?: string;
}

export interface PieceDetail {
  id: string;
  title: string;
  description: string;
  category: string;
  categoryId: string;
  chatLabel: string;
  publisher: string;
  publisherOnline: boolean;
  chatRateShannons: string;
  blockSeconds: number;
  sections: PieceSection[];
}

export interface SectionContent {
  id: string;
  pieceId: string;
  index: number;
  title: string;
  body: string;
  priceShannons: string;
  isFree: boolean;
}

export interface PaymentRequest {
  invoiceId: string;
  invoice: string;
  amountShannons: string;
  expiresAt: string;
}

export interface ConfirmPaymentResult {
  status: 'paid' | 'pending' | 'expired';
  unlocked: boolean;
  section?: SectionContent;
}

export interface StarterCreditResult {
  txHash: string;
  amountShannons: string;
}

export interface CreatePieceInput {
  title: string;
  category: string;
  description: string;
  sections: Array<{
    title: string;
    body: string;
    priceShannons?: string;
    isFree?: boolean;
  }>;
}

export interface PublisherPieceStat {
  id: string;
  title: string;
  earningsShannons: string;
}

export interface PublisherActivityEvent {
  id: string;
  type: 'unlock' | 'chat' | string;
  label: string;
  amountShannons: string;
  at: string;
  readerLabel: string;
}

export interface PublisherActiveChat {
  chatId: string;
  readerLabel: string;
  startedAt: string;
}

export interface PublisherDashboard {
  totalEarningsShannons: string;
  readers: number;
  chatSessions: number;
  pieces: PublisherPieceStat[];
  recentEvents: PublisherActivityEvent[];
  activeChats: PublisherActiveChat[];
}

export interface PublisherBalance {
  earnedShannons: string;
  paidOutShannons: string;
  availableShannons: string;
  minPayoutShannons: string;
}

export interface PublisherPayout {
  payoutId: string;
  status: 'pending' | 'paid' | 'failed' | string;
  amountShannons: string;
  feeShannons: string;
  createdAt: string;
  paidAt: string | null;
}

export interface PieceProof {
  pieceId: string;
  contentHash: string;
  anchored: boolean;
  txHash: string | null;
  anchoredAt: string | null;
  explorerUrl: string | null;
}

export type ChatStopReason =
  | 'reader_stopped'
  | 'publisher_stopped'
  | 'cap_reached'
  | 'publisher_idle'
  | 'payment_failed';

export interface ChatMessage {
  id?: string;
  from: 'reader' | 'publisher';
  text: string;
  at: string;
}

export interface StartChatResult {
  chatId: string;
  freeUntil: string;
  rateShannonsPerBlock: string;
  blockSeconds: number;
}

export interface ChatSessionDetail {
  id: string;
  role: 'reader' | 'publisher';
  status: 'active' | 'paused' | 'ended';
  capShannons: string;
  spentShannons: string;
  rateShannonsPerBlock: string;
  blockSeconds: number;
  startedAt: string;
  freeUntil: string;
  stopReason: ChatStopReason | null;
  receiptId: string | null;
  pendingInvoice: {
    invoiceId: string;
    invoice: string;
    amountShannons: string;
  } | null;
  messages: ChatMessage[];
}

export interface StopChatResult {
  status: 'ended';
  reason: ChatStopReason | null;
  receiptId: string | null;
}

export type ChatSocketEvent =
  | { type: 'hello'; role: 'reader' | 'publisher'; status: 'active' | 'paused' | 'ended' }
  | { type: 'message'; from: 'reader' | 'publisher'; text: string; at: string }
  | { type: 'invoice_due'; invoiceId: string; invoice: string; amountShannons: string; dueBy?: string }
  | { type: 'payment_confirmed'; amountShannons: string }
  | { type: 'warning'; reason: string }
  | { type: 'stopped'; reason: ChatStopReason | null; receiptId: string | null };

export interface ReceiptSummary {
  id: string;
  kind: 'unlock' | 'chat' | string;
  title: string;
  totalShannons: string;
  createdAt: string;
}

export interface ReceiptLine {
  label: string;
  amountShannons: string;
}

export interface ReceiptDetail extends ReceiptSummary {
  pieceId?: string;
  publisher?: string;
  stopReason?: ChatStopReason;
  minutesBilled?: number;
  lines: ReceiptLine[];
}

export interface AuthSession {
  email: string;
  displayName: string;
  accountAddress: string;
}

export type SetupStage =
  | 'idle'
  | 'signed_in'
  | 'starter_credit'
  | 'preparing_balance'
  | 'ready'
  | 'slow'
  | 'error';

export type AppErrorCode =
  | 'PAYMENT_REQUIRED'
  | 'ALREADY_UNLOCKED'
  | 'ALREADY_GRANTED'
  | 'UNAUTHENTICATED'
  | 'RATE_LIMITED'
  | 'CAP_REACHED'
  | 'INSUFFICIENT_BALANCE'
  | 'INVOICE_EXPIRED'
  | 'ROUTE_NOT_FOUND'
  | 'PAYMENT_FAILED'
  | 'PAYOUT_FAILED'
  | 'CREDIT_FAILED'
  | 'NOT_FOUND'
  | 'INVALID_INPUT'
  | 'OFFLINE'
  | 'NETWORK_ERROR'
  | 'INTERNAL';
