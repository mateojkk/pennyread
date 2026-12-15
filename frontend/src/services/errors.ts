import type { AppErrorCode, ChatStopReason } from '../types/models';

const ERROR_MESSAGES: Record<AppErrorCode, string> = {
  PAYMENT_REQUIRED: 'Unlock this section to keep reading.',
  ALREADY_UNLOCKED: 'This section is already open.',
  ALREADY_GRANTED: 'Starter credit was already added.',
  UNAUTHENTICATED: 'Sign in to continue.',
  RATE_LIMITED: 'Slow down a little. Try again in a moment.',
  CAP_REACHED: 'Starter credit is busy right now. Try again later.',
  INSUFFICIENT_BALANCE: 'You’re out of credit.',
  INVOICE_EXPIRED: 'That took too long. Try again.',
  ROUTE_NOT_FOUND: 'We can’t reach the author right now. Try again in a moment.',
  PAYMENT_FAILED: 'We couldn’t complete that. Try again.',
  PAYOUT_FAILED: 'We couldn’t send that. Try again.',
  CREDIT_FAILED: 'We couldn’t add your starter credit. Try again.',
  NOT_FOUND: 'We couldn’t find that.',
  INVALID_INPUT: 'Please check the details and try again.',
  OFFLINE: 'You’re offline. Check your connection and try again.',
  NETWORK_ERROR: 'We couldn’t reach Pennyread right now. Try again.',
  INTERNAL: 'Something went wrong. Try again.',
};

export function toUserErrorMessage(code: AppErrorCode): string {
  return ERROR_MESSAGES[code] ?? ERROR_MESSAGES.INTERNAL;
}

export class AppError extends Error {
  readonly code: AppErrorCode;
  readonly status?: number;
  readonly userMessage: string;
  readonly extra?: Record<string, unknown>;

  constructor(
    code: AppErrorCode,
    status?: number,
    customMessage?: string,
    extra?: Record<string, unknown>,
  ) {
    const userMessage = customMessage ?? toUserErrorMessage(code);
    super(userMessage);
    this.name = 'AppError';
    this.code = code;
    this.status = status;
    this.userMessage = userMessage;
    this.extra = extra;
  }
}

export function isAppError(err: unknown): err is AppError {
  return err instanceof AppError;
}

export function describeStopReason(
  reason: ChatStopReason | null,
  viewerRole: 'reader' | 'publisher',
): string {
  switch (reason) {
    case 'reader_stopped':
      return viewerRole === 'reader' ? 'You ended this chat.' : 'The reader ended this chat.';
    case 'publisher_stopped':
      return viewerRole === 'reader' ? 'The author ended this chat.' : 'You ended this chat.';
    case 'cap_reached':
      return viewerRole === 'reader'
        ? 'You reached your spending limit.'
        : 'The reader reached their spending limit.';
    case 'publisher_idle':
      return viewerRole === 'reader'
        ? 'The author stepped away. You were not charged for the unfinished minute.'
        : 'This chat ended because your screen was quiet for a minute.';
    case 'payment_failed':
      return viewerRole === 'reader'
        ? 'We couldn’t complete the last payment, so this chat ended.'
        : 'This chat ended because a payment could not complete.';
    default:
      return 'This chat has ended.';
  }
}
