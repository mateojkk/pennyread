import type { KeyWayChannel } from '@ckb-keyway/react';
import type { AuthSession, SetupStage } from '../types/models';
import { api } from './api';
import { AppError, isAppError } from './errors';
import { getKeyWayRuntime } from './keywayBridge';

const BALANCE_PREFIX = 'pennyread.balance.v1:';
const READY_PREFIX = 'pennyread.ready.v1:';
const FALLBACK_STARTER_SHANNONS = '50000000000';

type BalanceListener = (balanceShannons: string) => void;
const listeners = new Set<BalanceListener>();

function keyForBalance(email: string): string {
  return `${BALANCE_PREFIX}${email.toLowerCase()}`;
}

function keyForReady(email: string): string {
  return `${READY_PREFIX}${email.toLowerCase()}`;
}

function readBalance(email: string): bigint {
  try {
    const raw = localStorage.getItem(keyForBalance(email));
    if (!raw) return 0n;
    return BigInt(raw);
  } catch {
    return 0n;
  }
}

function writeBalance(email: string, amount: bigint): void {
  const safe = amount < 0n ? 0n : amount;
  localStorage.setItem(keyForBalance(email), safe.toString());
  listeners.forEach((fn) => fn(safe.toString()));
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function randomHex16(): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function sumSpendableChannels(channels: KeyWayChannel[]): bigint {
  return channels
    .filter((ch) => ch.status === 'ready' && ch.asset.kind === 'ckb')
    .reduce((acc, ch) => acc + ch.canSend, 0n);
}

function mapKeyWayErrorCode(code?: string): AppError {
  switch (code) {
    case 'NO_ROUTE':
    case 'INSUFFICIENT_ROUTE_LIQUIDITY':
    case 'PEER_OFFLINE':
      return new AppError('ROUTE_NOT_FOUND', 502);
    case 'INVOICE_EXPIRED':
    case 'PAYMENT_TIMEOUT':
      return new AppError('INVOICE_EXPIRED', 408);
    default:
      return new AppError('PAYMENT_FAILED', 502);
  }
}

/**
 * Thin payments & balance module wired to @ckb-keyway/react hosted node mode,
 * with automatic local settlement when running against api/'s mock provider.
 */
export const fiber = {
  getBalanceShannons(email: string | null | undefined): string {
    if (!email) return '0';
    return readBalance(email).toString();
  },

  isReady(email: string | null | undefined): boolean {
    if (!email) return false;
    return localStorage.getItem(keyForReady(email)) === '1';
  },

  canTopUp(): boolean {
    return false;
  },

  /**
   * Syncs live spendable balance from KeyWay channels / account when authenticated.
   */
  syncExternalBalance(
    email: string,
    channels: KeyWayChannel[],
    onChainBalance?: bigint,
  ): void {
    const spendable = sumSpendableChannels(channels);
    if (spendable > 0n) {
      writeBalance(email, spendable);
    } else if (typeof onChainBalance === 'bigint' && onChainBalance > 0n) {
      if (localStorage.getItem(keyForBalance(email)) === null) {
        writeBalance(email, onChainBalance);
      }
    }
  },

  /**
   * Run post-sign-in setup in the background:
   * signed_in -> starter_credit -> preparing_balance -> ready.
   */
  async setupAccount(
    session: AuthSession,
    onStage: (stage: SetupStage) => void,
  ): Promise<string> {
    onStage('signed_in');
    await wait(260);

    onStage('starter_credit');
    try {
      const granted = await api.claimStarterCredit(session.accountAddress);
      const next = readBalance(session.email) + BigInt(granted.amountShannons);
      writeBalance(session.email, next);
    } catch (err) {
      if (isAppError(err) && err.code === 'ALREADY_GRANTED') {
        if (localStorage.getItem(keyForBalance(session.email)) === null) {
          writeBalance(session.email, BigInt(FALLBACK_STARTER_SHANNONS));
        }
      } else {
        throw err;
      }
    }

    onStage('preparing_balance');
    const rt = getKeyWayRuntime();
    if (rt?.authenticated) {
      try {
        if (rt.fiberStatus !== 'running') {
          await rt.startFiber();
        }
        const channels = await rt.refreshChannels();
        this.syncExternalBalance(session.email, channels, rt.onChainBalance);
      } catch {
        // Keep local setup resilient if hosted node is still warming up
      }
    } else {
      await wait(550);
    }

    localStorage.setItem(keyForReady(session.email), '1');
    onStage('ready');
    return readBalance(session.email).toString();
  },

  /**
   * Pay a payment request automatically with zero confirmation dialog.
   * Uses KeyWay's estimatePayment + payInvoice for real Fiber requests,
   * and api.settleLocalPayment for local fibt-mock-* requests.
   */
  async pay(paymentRequest: string, amountShannons: string, email: string): Promise<void> {
    const cost = BigInt(amountShannons);

    if (paymentRequest.startsWith('fibt-mock-')) {
      const current = readBalance(email);
      if (current < cost) {
        throw new AppError('INSUFFICIENT_BALANCE', 402);
      }
      const res = await api.settleLocalPayment(paymentRequest);
      if (!res.paid) {
        throw new AppError('PAYMENT_FAILED', 502);
      }
      writeBalance(email, current - cost);
      return;
    }

    const rt = getKeyWayRuntime();
    if (!rt?.authenticated || !rt.payInvoice) {
      throw new AppError('PAYMENT_FAILED', 502);
    }

    if (rt.fiberStatus !== 'running') {
      await rt.startFiber();
    }

    if (rt.estimatePayment) {
      const estimate = await rt.estimatePayment({ invoice: paymentRequest });
      if (!estimate.routable) {
        throw mapKeyWayErrorCode(estimate.error?.code);
      }
    }

    try {
      await rt.payInvoice(paymentRequest);
    } catch (err) {
      const errCode = (err as { code?: string } | null)?.code;
      throw mapKeyWayErrorCode(errCode);
    }

    const channels = await rt.refreshChannels().catch(() => rt.channels);
    const spendable = sumSpendableChannels(channels);
    if (spendable > 0n) {
      writeBalance(email, spendable);
    } else {
      writeBalance(email, readBalance(email) - cost);
    }
  },

  /**
   * Creates a payment request from the publisher's own balance for Withdraw:
   * uses KeyWay's node.newInvoice (hex shannons) when connected to a live hosted node,
   * or a valid fibt-mock-<amount>-<hex16> request when running against api/'s mock provider.
   */
  async createPayoutRequest(amountShannons: string): Promise<string> {
    const amount = BigInt(amountShannons);
    if (amount <= 0n) {
      throw new AppError('INVALID_INPUT', 400);
    }

    const rt = getKeyWayRuntime();
    if (rt?.authenticated && rt.fiberStatus === 'running') {
      const hexAmount = `0x${amount.toString(16)}` as `0x${string}`;
      if (rt.node?.newInvoice) {
        const res = await rt.node.newInvoice({
          amount: hexAmount,
          description: 'Pennyread earnings withdrawal',
        });
        return res.invoice_address;
      }
      if (rt.createInvoice) {
        const res = await rt.createInvoice({
          amount: hexAmount,
          description: 'Pennyread earnings withdrawal',
        });
        return res.invoice_address;
      }
    }

    return `fibt-mock-${amount.toString()}-${randomHex16()}`;
  },

  /**
   * Reflects received publisher withdrawal in the visible balance immediately.
   */
  creditBalance(email: string, amountShannons: string): void {
    const current = readBalance(email);
    writeBalance(email, current + BigInt(amountShannons));
  },

  /**
   * Return remaining balance to the account address (Account/Settings -> Details -> Cash out).
   */
  async cashOut(email: string): Promise<{ returnedShannons: string }> {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      throw new AppError('OFFLINE');
    }
    const current = readBalance(email);
    const rt = getKeyWayRuntime();
    if (rt?.authenticated && rt.closeChannel && rt.channels.length > 0) {
      for (const ch of rt.channels) {
        if (ch.status === 'ready') {
          await rt.closeChannel(ch.id);
        }
      }
      await rt.refreshChannels().catch(() => []);
    } else {
      await wait(350);
    }
    writeBalance(email, 0n);
    return { returnedShannons: current.toString() };
  },

  subscribe(listener: BalanceListener): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};
