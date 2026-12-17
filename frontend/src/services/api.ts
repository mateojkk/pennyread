import type {
  AppErrorCode,
  Category,
  ChatSessionDetail,
  ChatSocketEvent,
  ConfirmPaymentResult,
  CreatePieceInput,
  PaymentRequest,
  PieceDetail,
  PieceProof,
  PieceSummary,
  PublisherBalance,
  PublisherDashboard,
  PublisherPayout,
  ReceiptDetail,
  ReceiptSummary,
  SectionContent,
  StartChatResult,
  StarterCreditResult,
  StopChatResult,
} from '../types/models';
import { auth } from './auth';
import { AppError } from './errors';

const HOSTED_API = 'https://pennyread-api-y2xr.onrender.com';

function resolveApiBase(): string {
  const configured = (import.meta.env.VITE_API_URL as string | undefined)?.trim();
  if (configured) return configured.replace(/\/+$/, '');
  const host = typeof window !== 'undefined' ? window.location.hostname : 'localhost';
  if (host === 'localhost' || host === '127.0.0.1') return '';
  return HOSTED_API;
}

const API_BASE = resolveApiBase();

function mapBackendCode(status: number, rawCode?: string): AppErrorCode {
  if (rawCode === 'PAYMENT_REQUIRED' || status === 402) return 'PAYMENT_REQUIRED';
  if (rawCode === 'ALREADY_UNLOCKED') return 'ALREADY_UNLOCKED';
  if (rawCode === 'ALREADY_GRANTED') return 'ALREADY_GRANTED';
  if (rawCode === 'UNAUTHENTICATED' || status === 401) return 'UNAUTHENTICATED';
  if (rawCode === 'CAP_REACHED') return 'CAP_REACHED';
  if (rawCode === 'RATE_LIMITED' || status === 429) return 'RATE_LIMITED';
  if (rawCode === 'INSUFFICIENT_BALANCE') return 'INSUFFICIENT_BALANCE';
  if (rawCode === 'PAYOUT_FAILED') return 'PAYOUT_FAILED';
  if (rawCode === 'INVOICE_EXPIRED') return 'INVOICE_EXPIRED';
  if (rawCode === 'ROUTE_NOT_FOUND') return 'ROUTE_NOT_FOUND';
  if (rawCode === 'CREDIT_FAILED') return 'CREDIT_FAILED';
  if (rawCode === 'NOT_FOUND' || status === 404) return 'NOT_FOUND';
  if (rawCode === 'INVALID_INPUT' || status === 400) return 'INVALID_INPUT';
  return 'INTERNAL';
}

async function request<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH';
    body?: unknown;
    requireAuth?: boolean;
    signal?: AbortSignal;
  } = {},
): Promise<T> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new AppError('OFFLINE');
  }

  const session = auth.getSession();
  if (options.requireAuth && !session) {
    throw new AppError('UNAUTHENTICATED', 401);
  }

  const headers: Record<string, string> = {};
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (session?.email) {
    headers['x-user-email'] = session.email;
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: options.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      throw new AppError('OFFLINE');
    }
    throw new AppError('NETWORK_ERROR');
  }

  let payload: unknown = null;
  const text = await res.text();
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }

  if (!res.ok) {
    const obj = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : null;
    const rawCode =
      obj && 'error' in obj
        ? ((obj.error as { code?: string } | undefined)?.code ?? undefined)
        : undefined;
    const code = mapBackendCode(res.status, rawCode);
    throw new AppError(code, res.status, undefined, obj ?? undefined);
  }

  return payload as T;
}

export interface ChatSocketHandle {
  sendMessage: (text: string) => void;
  sendHeartbeat: () => void;
  close: () => void;
}

export interface ChatSocketCallbacks {
  onOpen?: () => void;
  onEvent: (event: ChatSocketEvent) => void;
  onClose?: (code: number) => void;
  onError?: () => void;
}

function buildWsUrl(chatId: string, email: string): string {
  const qs = `email=${encodeURIComponent(email)}`;
  if (API_BASE) {
    const wsBase = API_BASE.replace(/^http/i, 'ws');
    return `${wsBase}/ws/chats/${encodeURIComponent(chatId)}?${qs}`;
  }
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws/chats/${encodeURIComponent(chatId)}?${qs}`;
}

/**
 * Thin backend API module connected to the Pennyread API server.
 * Every screen calls only this module for data and real-time chat events.
 */
export interface UserProfile { id: string; email: string; displayName: string; username: string | null; bio: string; }
export interface ProfileUpdate { username?: string | null; displayName?: string; bio?: string; }

export const api = {
  getProfile: () => request<UserProfile>('/api/me/profile', { requireAuth: true }),
  updateProfile: (update: ProfileUpdate) => request<UserProfile>('/api/me/profile', { method: 'PATCH', body: update, requireAuth: true }),
  getHealth(signal?: AbortSignal): Promise<{ ok: boolean; payments: string }> {
    return request<{ ok: boolean; payments: string }>('/healthz', { signal });
  },

  listCategories(signal?: AbortSignal): Promise<Category[]> {
    return request<Category[]>('/api/categories', { signal });
  },

  listPieces(category?: string, signal?: AbortSignal): Promise<PieceSummary[]> {
    const query = category && category !== 'all' ? `?category=${encodeURIComponent(category)}` : '';
    return request<PieceSummary[]>(`/api/pieces${query}`, { signal });
  },

  getPiece(pieceId: string, signal?: AbortSignal): Promise<PieceDetail> {
    return request<PieceDetail>(`/api/pieces/${encodeURIComponent(pieceId)}`, { signal });
  },

  getSection(sectionId: string, signal?: AbortSignal): Promise<SectionContent> {
    return request<SectionContent>(`/api/sections/${encodeURIComponent(sectionId)}`, { signal });
  },

  createSectionPaymentRequest(sectionId: string): Promise<PaymentRequest> {
    return request<PaymentRequest>(`/api/sections/${encodeURIComponent(sectionId)}/invoice`, {
      method: 'POST',
      requireAuth: true,
    });
  },

  confirmPayment(invoiceId: string): Promise<ConfirmPaymentResult> {
    return request<ConfirmPaymentResult>(`/api/invoices/${encodeURIComponent(invoiceId)}/confirm`, {
      method: 'POST',
      requireAuth: true,
    });
  },

  claimStarterCredit(ckbAddress: string): Promise<StarterCreditResult> {
    return request<StarterCreditResult>('/api/credit/starter', {
      method: 'POST',
      body: { ckbAddress },
      requireAuth: true,
    });
  },

  createPiece(input: CreatePieceInput): Promise<{ id: string }> {
    return request<{ id: string }>('/api/pieces', {
      method: 'POST',
      body: input,
      requireAuth: true,
    });
  },

  pingPublisherPresence(): Promise<{ ok: boolean }> {
    return request<{ ok: boolean }>('/api/publisher/presence', {
      method: 'POST',
      requireAuth: true,
    });
  },

  getPublisherDashboard(signal?: AbortSignal): Promise<PublisherDashboard> {
    return request<PublisherDashboard>('/api/publisher/dashboard', {
      requireAuth: true,
      signal,
    });
  },

  getPublisherBalance(signal?: AbortSignal): Promise<PublisherBalance> {
    return request<PublisherBalance>('/api/publisher/balance', {
      requireAuth: true,
      signal,
    });
  },

  listPublisherPayouts(signal?: AbortSignal): Promise<PublisherPayout[]> {
    return request<PublisherPayout[]>('/api/publisher/payouts', {
      requireAuth: true,
      signal,
    });
  },

  requestPublisherPayout(invoice: string): Promise<PublisherPayout> {
    return request<PublisherPayout>('/api/publisher/payout', {
      method: 'POST',
      body: { invoice },
      requireAuth: true,
    });
  },

  getPieceProof(pieceId: string, signal?: AbortSignal): Promise<PieceProof> {
    return request<PieceProof>(`/api/pieces/${encodeURIComponent(pieceId)}/proof`, { signal });
  },

  startChat(pieceId: string, capShannons: string): Promise<StartChatResult> {
    return request<StartChatResult>('/api/chats', {
      method: 'POST',
      body: { pieceId, capShannons },
      requireAuth: true,
    });
  },

  getChat(chatId: string, signal?: AbortSignal): Promise<ChatSessionDetail> {
    return request<ChatSessionDetail>(`/api/chats/${encodeURIComponent(chatId)}`, {
      requireAuth: true,
      signal,
    });
  },

  stopChat(chatId: string): Promise<StopChatResult> {
    return request<StopChatResult>(`/api/chats/${encodeURIComponent(chatId)}/stop`, {
      method: 'POST',
      requireAuth: true,
    });
  },

  connectChatSocket(
    chatId: string,
    email: string,
    callbacks: ChatSocketCallbacks,
  ): ChatSocketHandle {
    const ws = new WebSocket(buildWsUrl(chatId, email));

    ws.onopen = () => {
      callbacks.onOpen?.();
    };
    ws.onmessage = (ev) => {
      try {
        const parsed = JSON.parse(String(ev.data)) as ChatSocketEvent;
        callbacks.onEvent(parsed);
      } catch {
        // Ignore malformed frames
      }
    };
    ws.onerror = () => {
      callbacks.onError?.();
    };
    ws.onclose = (ev) => {
      callbacks.onClose?.(ev.code);
    };

    return {
      sendMessage(text: string) {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'message', text }));
        }
      },
      sendHeartbeat() {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'heartbeat' }));
        }
      },
      close() {
        ws.close();
      },
    };
  },

  listReceipts(signal?: AbortSignal): Promise<ReceiptSummary[]> {
    return request<ReceiptSummary[]>('/api/me/receipts', {
      requireAuth: true,
      signal,
    });
  },

  getReceipt(receiptId: string, signal?: AbortSignal): Promise<ReceiptDetail> {
    return request<ReceiptDetail>(`/api/receipts/${encodeURIComponent(receiptId)}`, {
      requireAuth: true,
      signal,
    });
  },

  /**
   * Used only by the local fiber adapter when the backend runs with DEV_ROUTES=true.
   * Removed automatically when fiber.ts is swapped to the KeyWay SDK.
   */
  settleLocalPayment(invoice: string): Promise<{ paid: boolean }> {
    return request<{ paid: boolean }>('/api/dev/mock-pay', {
      method: 'POST',
      body: { invoice },
    });
  },
};
