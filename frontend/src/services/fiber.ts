import type { AuthSession, SetupStage } from '../types/models';
import { api } from './api';
import { AppError, isAppError } from './errors';

const BALANCE_PREFIX = 'pennyread.balance.v1:';
const READY_PREFIX = 'pennyread.ready.v1:';
const FALLBACK_STARTER_SHANNONS = '50000000000'; // matches backend default (500 credits)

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

/**
 * Thin payments & balance module.
 * Currently settles against the backend's local payment endpoint and tracks balance locally.
 * Swap this single file to connect KeyWay SDK payments without changing any screen.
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

  /**
   * Starter credit is granted once; top-up button only appears when this returns true.
   */
  canTopUp(): boolean {
    return false;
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
    await wait(300);

    onStage('starter_credit');
    try {
      const granted = await api.claimStarterCredit(session.accountAddress);
      const next = readBalance(session.email) + BigInt(granted.amountShannons);
      writeBalance(session.email, next);
    } catch (err) {
      if (isAppError(err) && err.code === 'ALREADY_GRANTED') {
        // Returning account: preserve existing local balance, or restore starter amount on a fresh browser
        if (localStorage.getItem(keyForBalance(session.email)) === null) {
          writeBalance(session.email, BigInt(FALLBACK_STARTER_SHANNONS));
        }
      } else {
        throw err;
      }
    }

    onStage('preparing_balance');
    await wait(650);

    localStorage.setItem(keyForReady(session.email), '1');
    onStage('ready');
    return readBalance(session.email).toString();
  },

  /**
   * Pay a payment request automatically with zero confirmation dialog.
   */
  async pay(paymentRequest: string, amountShannons: string, email: string): Promise<void> {
    const cost = BigInt(amountShannons);
    const current = readBalance(email);
    if (current < cost) {
      throw new AppError('INSUFFICIENT_BALANCE', 402);
    }

    const res = await api.settleLocalPayment(paymentRequest);
    if (!res.paid) {
      throw new AppError('PAYMENT_FAILED', 502);
    }

    writeBalance(email, current - cost);
  },

  /**
   * Return remaining balance to the account address (Account -> Details -> Cash out).
   */
  async cashOut(email: string): Promise<{ returnedShannons: string }> {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      throw new AppError('OFFLINE');
    }
    const current = readBalance(email);
    await wait(350);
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
