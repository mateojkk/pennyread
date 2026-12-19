import { ccc } from '@ckb-ccc/core';
import type { KeyWayChannel } from '@ckb-keyway/react';
import type { AuthSession, SetupStage } from '../types/models';
import { api } from './api';
import { AppError, isAppError } from './errors';
import { getKeyWayRuntime, type KeyWayRuntime } from './keywayBridge';

// v2: drop simulated local balances from mock mode; live balance comes from channels.
const BALANCE_PREFIX = 'pennyread.balance.v2:';
const READY_PREFIX = 'pennyread.ready.v2:';
const CLAIMED_PREFIX = 'pennyread.starterClaimed.v1:';
const FALLBACK_STARTER_SHANNONS = '50000000000';

// Add credit: simulated mode adds 100 credits; real mode opens a balance from the funds the user claimed.
const SIMULATED_TOP_UP_SHANNONS = 10_000_000_000n;
const MIN_OPEN_SHANNONS = 40_000_000_000n; // KeyWay public peers accept at least 400 credits
const MAX_OPEN_SHANNONS = 100_000_000_000n; // open at most 1,000 credits at a time
const KEEP_BACK_SHANNONS = 10_000_000_000n; // left in the account for network costs

// While signed in, keep this much spendable credit prepared from on-chain funds (3 channels of 1,000).
// The rest stays on the account address and can be opened later or cashed out.
const WATCH_TARGET_SHANNONS = 300_000_000_000n;
const WATCH_INTERVAL_MS = 15_000;

type PaymentsMode = 'mock' | 'fiber';
let paymentsMode: PaymentsMode | null = null;
let paymentsModePromise: Promise<PaymentsMode> | null = null;

type BalanceListener = (balanceShannons: string) => void;
const listeners = new Set<BalanceListener>();

type NoticeListener = (text: string) => void;
const noticeListeners = new Set<NoticeListener>();

function notify(text: string): void {
  noticeListeners.forEach((fn) => fn(text));
}

let watchTimer: number | null = null;
let watchBusy = false;
// A wallet transfer is in flight: the watcher must not open channels with the same funds.
let withdrawInProgress = false;

function detectPaymentsMode(): Promise<PaymentsMode> {
  if (paymentsMode) return Promise.resolve(paymentsMode);
  if (!paymentsModePromise) {
    paymentsModePromise = api
      .getHealth()
      .then((health) => {
        paymentsMode = health.payments === 'fiber' ? 'fiber' : 'mock';
        return paymentsMode;
      })
      .catch(() => {
        paymentsModePromise = null;
        return 'fiber' as const;
      });
  }
  return paymentsModePromise;
}

function isLocalDevApi(): boolean {
  const base = (import.meta.env.VITE_API_URL as string | undefined)?.trim();
  try {
    const url = new URL(base || '/', window.location.origin);
    return url.hostname === 'localhost' || url.hostname === '127.0.0.1';
  } catch {
    return false;
  }
}

void detectPaymentsMode();

function keyForBalance(email: string): string {
  return `${BALANCE_PREFIX}${email.toLowerCase()}`;
}

function keyForReady(email: string): string {
  return `${READY_PREFIX}${email.toLowerCase()}`;
}

function keyForClaimed(email: string): string {
  return `${CLAIMED_PREFIX}${email.toLowerCase()}`;
}

function markClaimed(email: string): void {
  try {
    localStorage.setItem(keyForClaimed(email), '1');
  } catch {
    // ignore storage errors
  }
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

/** Waits for funds to show up in the account (a claim or starter credit takes a few seconds to land). */
async function waitForAccountFunds(rt: KeyWayRuntime, atLeast: bigint, maxMs: number): Promise<bigint> {
  const end = Date.now() + maxMs;
  let balance = rt.onChainBalance ?? 0n;
  for (;;) {
    if (rt.refreshBalance) {
      try {
        balance = await rt.refreshBalance();
      } catch {
        // try again on the next round
      }
    }
    if (balance >= atLeast || Date.now() >= end) return balance;
    await wait(3000);
  }
}

/** Mirrors the node's spendable channel balance, keeping a known balance while channels are still loading. */
function applyChannelBalance(email: string, channels: KeyWayChannel[]): bigint {
  const spendable = sumSpendableChannels(channels);
  if (channels.length === 0 && spendable === 0n && readBalance(email) > 0n) return spendable;
  writeBalance(email, spendable);
  return spendable;
}

/**
 * Turns on-chain funds into spendable credit until the watch target is covered.
 * Each channel open is capped, so several may be needed.
 */
async function prepareMoreBalance(email: string, rt: KeyWayRuntime): Promise<void> {
  let spendable = sumSpendableChannels(await rt.refreshChannels().catch(() => rt.channels));
  const need = MIN_OPEN_SHANNONS + KEEP_BACK_SHANNONS;
  while (spendable < WATCH_TARGET_SHANNONS) {
    const funds = await waitForAccountFunds(rt, need, 0);
    if (funds < need) return;
    notify('Preparing your balance…');
    if (!(await openBalanceFromFunds(email, rt, funds))) return;
    notify('Credit arrived.');
    spendable = sumSpendableChannels(await rt.refreshChannels().catch(() => rt.channels));
  }
}

async function watchTick(email: string): Promise<void> {
  if (watchBusy || withdrawInProgress) return;
  watchBusy = true;
  try {
    if ((await detectPaymentsMode()) === 'mock') return;
    const rt = getKeyWayRuntime();
    if (!rt?.authenticated) return;
    if (rt.fiberStatus === 'stopped' || rt.fiberStatus === 'error') {
      await rt.startFiber();
    }
    applyChannelBalance(email, await rt.refreshChannels().catch(() => rt.channels));
    if (rt.fiberStatus === 'running') await prepareMoreBalance(email, rt);
  } catch {
    // The next tick retries.
  } finally {
    watchBusy = false;
  }
}

/** Opens a balance from the account funds and waits until it can be spent. Returns false if it did not get ready. */
async function openBalanceFromFunds(email: string, rt: KeyWayRuntime, funds: bigint): Promise<boolean> {
  if (!rt.openChannel) return false;
  const amount = funds - KEEP_BACK_SHANNONS;
  if (amount < MIN_OPEN_SHANNONS) return false;
  await rt.openChannel({ fundingAmount: amount > MAX_OPEN_SHANNONS ? MAX_OPEN_SHANNONS : amount });
  const end = Date.now() + 4 * 60_000;
  while (Date.now() < end) {
    const channels = await rt.refreshChannels().catch(() => rt.channels);
    const remaining = sumSpendableChannels(channels);
    if (remaining > 0n) {
      writeBalance(email, remaining);
      return true;
    }
    await wait(4000);
  }
  return false;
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
    case 'FEE_LIMIT_EXCEEDED':
      return new AppError(
        'PAYMENT_FAILED',
        502,
        'The network cost for this unlock is higher than usual. Try again in a moment.',
      );
    case 'WAITING_ONCHAIN_SETTLEMENT':
      return new AppError(
        'PAYMENT_FAILED',
        502,
        'Your balance is still being prepared. Try again in a moment.',
      );
    case 'HOSTED_NODE_UNAVAILABLE':
    case 'CHANNEL_FAILED':
      return new AppError(
        'PAYMENT_FAILED',
        502,
        'Your balance is briefly unavailable. Try again in a moment.',
      );
    case 'DEVICE_IN_USE':
      return new AppError(
        'PAYMENT_FAILED',
        409,
        'Your account is open in another browser. Close it there, then try again in about two minutes.',
      );
    case 'SELF_PAYMENT':
      return new AppError('PAYMENT_FAILED', 400, 'This is your own piece, so there is nothing to pay.');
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

  /** True when this account already used its one free credit (learned when the claim was made here). */
  hasClaimedFreeCredit(email: string | null | undefined): boolean {
    if (!email) return false;
    try {
      return localStorage.getItem(keyForClaimed(email)) === '1';
    } catch {
      return false;
    }
  },

  canTopUp(): boolean {
    return true;
  },

  /** Simulated mode only: "Fund it yourself" adds 100 credits at once. */
  addSimulatedCredit(email: string): void {
    writeBalance(email, readBalance(email) + SIMULATED_TOP_UP_SHANNONS);
  },

  /**
   * Free credit for a new account (one claim per account). Says plainly what happened so the screen can too.
   */
  async claimFreeCredit(
    email: string,
    accountAddress: string,
  ): Promise<{ status: 'added' | 'pending' | 'already' | 'busy' }> {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      throw new AppError('OFFLINE');
    }
    try {
      const granted = await api.claimStarterCredit(accountAddress);
      markClaimed(email);
      const mode = await detectPaymentsMode();
      if (mode === 'mock') {
        writeBalance(email, readBalance(email) + BigInt(granted.amountShannons));
        return { status: 'added' };
      }
      // Real mode: the credit counts once the hosted node can spend it from a channel.
      const { added } = await this.checkAccountFunds(email, 45_000);
      return { status: added ? 'added' : 'pending' };
    } catch (err) {
      if (isAppError(err) && err.code === 'ALREADY_GRANTED') {
        markClaimed(email);
        // Credit may already be on the account but not yet prepared for spending.
        const mode = await detectPaymentsMode();
        if (mode !== 'mock') {
          const res = await this.checkAccountFunds(email, 45_000).catch(() => ({ added: false }));
          if (res.added) return { status: 'added' };
        }
        return { status: 'already' };
      }
      if (isAppError(err) && (err.code === 'RATE_LIMITED' || err.code === 'CAP_REACHED')) {
        return { status: 'busy' };
      }
      throw err;
    }
  },

  /**
   * Real mode: looks for funds that arrived in the account and, when there are enough, opens a spendable
   * balance from them. waitMs = 0 checks once. Returns added: false when nothing usable has arrived yet.
   */
  async checkAccountFunds(email: string, waitMs = 0): Promise<{ added: boolean }> {
    const mode = await detectPaymentsMode();
    if (mode === 'mock') return { added: false };
    const rt = getKeyWayRuntime();
    if (!rt?.authenticated) {
      throw new AppError('UNAUTHENTICATED', 401);
    }
    if (rt.fiberStatus !== 'running') {
      await rt.startFiber();
    }
    const need = MIN_OPEN_SHANNONS + KEEP_BACK_SHANNONS;
    const funds = await waitForAccountFunds(rt, need, waitMs);
    if (funds < need) return { added: false };
    return { added: await openBalanceFromFunds(email, rt, funds) };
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
    if (paymentsMode === 'mock') {
      if (spendable > 0n) {
        writeBalance(email, spendable);
      } else if (typeof onChainBalance === 'bigint' && onChainBalance > 0n) {
        if (localStorage.getItem(keyForBalance(email)) === null) {
          writeBalance(email, onChainBalance);
        }
      }
      return;
    }
    // Live mode: only spendable channel balance is real. On-chain credit that
    // has not been prepared yet must not show as spendable balance.
    // Channels list is empty before the hosted node finishes loading on
    // refresh; do not overwrite a known balance with zero in that window.
    if (channels.length === 0 && spendable === 0n && readBalance(email) > 0n) return;
    writeBalance(email, spendable);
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
    const mode = await detectPaymentsMode();

    onStage('starter_credit');
    if (mode === 'mock' && localStorage.getItem(keyForReady(session.email)) === '1') {
      return readBalance(session.email).toString();
    }
    try {
      // KeyWay may report a short address before wallet setup finishes; wait for the full one.
      let claimAddress = session.accountAddress;
      for (let i = 0; i < 10 && (!claimAddress || claimAddress.length < 90); i += 1) {
        await wait(1500);
        const rtAddress = getKeyWayRuntime()?.address;
        if (rtAddress && rtAddress.length > (claimAddress?.length ?? 0)) claimAddress = rtAddress;
      }
      const granted = await api.claimStarterCredit(claimAddress);
      if (mode === 'mock') {
        const next = readBalance(session.email) + BigInt(granted.amountShannons);
        writeBalance(session.email, next);
      }
    } catch (err) {
      if (isAppError(err) && err.code === 'ALREADY_GRANTED') {
        markClaimed(session.email);
        if (mode === 'mock' && localStorage.getItem(keyForBalance(session.email)) === null) {
          writeBalance(session.email, BigInt(FALLBACK_STARTER_SHANNONS));
        }
      } else if (
        isAppError(err) &&
        (err.code === 'RATE_LIMITED' || err.code === 'CAP_REACHED')
      ) {
        // Do not block sign-in or setup when starter credit is temporarily busy.
        if (mode === 'mock' && localStorage.getItem(keyForBalance(session.email)) === null) {
          writeBalance(session.email, BigInt(FALLBACK_STARTER_SHANNONS));
        }
      } else if (mode === 'mock') {
        throw err;
      }
      // Live mode: do not crash setup on starter failure; funds may already
      // be on the account and preparing the balance below is what matters.
    }

    if (mode === 'mock') {
      localStorage.setItem(keyForReady(session.email), '1');
      onStage('ready');
      return readBalance(session.email).toString();
    }

    onStage('preparing_balance');
    const rt = getKeyWayRuntime();
    let spendable = 0n;
    if (rt?.authenticated) {
      // Channel opening can time out on the hosted node; retry instead of
      // marking the account ready with a balance that cannot be spent.
      for (let attempt = 0; attempt < 3 && spendable === 0n; attempt += 1) {
        try {
          if (rt.fiberStatus !== 'running') {
            await rt.startFiber();
          }
          const channels = await rt.refreshChannels();
          this.syncExternalBalance(session.email, channels, rt.onChainBalance);
          spendable = sumSpendableChannels(channels);
          if (spendable === 0n) {
            // Turn the starter funds into a balance that can be spent (about a minute).
            const funds = await waitForAccountFunds(rt, MIN_OPEN_SHANNONS + KEEP_BACK_SHANNONS, 45_000);
            if (await openBalanceFromFunds(session.email, rt, funds)) {
              spendable = sumSpendableChannels(await rt.refreshChannels().catch(() => rt.channels));
            }
          }
        } catch {
          // Hosted node may still be warming up; next attempt retries.
        }
        if (spendable === 0n && attempt < 2) await wait(5_000);
      }
    } else {
      await wait(550);
    }

    if (spendable > 0n) {
      localStorage.setItem(keyForReady(session.email), '1');
    } else {
      // Not ready yet: leave the flag unset so setup runs again next visit,
      // and pay() prepares the balance before attempting payment.
      localStorage.removeItem(keyForReady(session.email));
    }
    onStage('ready');
    return readBalance(session.email).toString();
  },

  /** True when the API runs with simulated payments and bills chats on its own. */
  async usesSimulatedPayments(): Promise<boolean> {
    return (await detectPaymentsMode()) === 'mock';
  },

  /**
   * Pay a payment request automatically with zero confirmation dialog.
   * Uses KeyWay's estimatePayment + payInvoice for real Fiber requests,
   * and api.settleLocalPayment for local fibt-mock-* requests.
   */
  async pay(paymentRequest: string, amountShannons: string, email: string): Promise<void> {
    const cost = BigInt(amountShannons);
    const mode = await detectPaymentsMode();

    if (paymentRequest.startsWith('fibt-mock-')) {
      const current = readBalance(email);
      if (current < cost) {
        throw new AppError('INSUFFICIENT_BALANCE', 402);
      }
      // Local API with DEV_ROUTES=true settles immediately through the dev route.
      // The hosted API has no dev route and marks the request paid on its own after a moment.
      if (mode === 'mock' && isLocalDevApi()) {
        const res = await api.settleLocalPayment(paymentRequest);
        if (!res.paid) {
          throw new AppError('PAYMENT_FAILED', 502);
        }
      }
      writeBalance(email, current - cost);
      return;
    }

    if (mode === 'mock') {
      throw new AppError('PAYMENT_FAILED', 502);
    }

    const rt = getKeyWayRuntime();
    if (!rt?.authenticated || !rt.payInvoice) {
      throw new AppError('PAYMENT_FAILED', 502);
    }

    if (rt.fiberStatus !== 'running') {
      await rt.startFiber();
    }

    // Credits on the account are not spendable until a balance is prepared.
    // Prepare it here instead of failing with a misleading route error.
    let spendable = sumSpendableChannels(await rt.refreshChannels().catch(() => rt.channels));
    if (spendable < cost) {
      await this.checkAccountFunds(email, 45_000).catch(() => ({ added: false }));
      spendable = sumSpendableChannels(await rt.refreshChannels().catch(() => rt.channels));
    }
    if (spendable < cost) {
      throw new AppError(
        'PAYMENT_FAILED',
        502,
        'Your balance is still being prepared. Try again in a moment.',
      );
    }

    if (rt.estimatePayment) {
      const estimate = await rt.estimatePayment({ invoice: paymentRequest });
      if (!estimate.routable) {
        console.warn('[pay] no route', {
          code: estimate.error?.code,
          message: estimate.error?.message,
        });
        throw mapKeyWayErrorCode(estimate.error?.code);
      }
    }

    try {
      await rt.payInvoice(paymentRequest);
    } catch (err) {
      const errCode = (err as { code?: string } | null)?.code;
      // Keep the raw failure in the console so a support check can name the cause.
      console.warn('[pay] payment failed', {
        code: errCode,
        message: err instanceof Error ? err.message : String(err),
      });
      throw mapKeyWayErrorCode(errCode);
    }

    const channels = await rt.refreshChannels().catch(() => rt.channels);
    const remaining = sumSpendableChannels(channels);
    writeBalance(email, remaining);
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

    const mode = await detectPaymentsMode();
    if (mode === 'mock') {
      return `fibt-mock-${amount.toString()}-${randomHex16()}`;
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
    if (paymentsMode !== 'mock') return; // live balance syncs from channels
    const current = readBalance(email);
    writeBalance(email, current + BigInt(amountShannons));
  },

  /** What the account address holds on-chain, in shannons. Not credit until prepared. */
  async getAccountFundsShannons(): Promise<bigint> {
    const rt = getKeyWayRuntime();
    if (!rt?.authenticated) return 0n;
    if (rt.refreshBalance) return await rt.refreshBalance().catch(() => rt.onChainBalance ?? 0n);
    return rt.onChainBalance ?? 0n;
  },

  /**
   * Sends money from the account address to a wallet address the user owns.
   * KeyWay shows the user the transaction to approve (and may ask for an emailed code).
   */
  async sendToAddress(to: string, amountShannons: bigint): Promise<string> {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      throw new AppError('OFFLINE');
    }
    if (amountShannons <= 0n) throw new AppError('INVALID_INPUT', 400);
    const rt = getKeyWayRuntime();
    if (!rt?.authenticated || !rt.signer) throw new AppError('UNAUTHENTICATED', 401);
    let script;
    try {
      ({ script } = await ccc.Address.fromString(to.trim(), rt.signer.client));
    } catch {
      throw new AppError('INVALID_INPUT', 400, 'That wallet address doesn’t look right.');
    }
    withdrawInProgress = true;
    try {
      const tx = ccc.Transaction.from({
        outputs: [{ lock: script, capacity: amountShannons }],
      });
      await tx.completeInputsByCapacity(rt.signer);
      await tx.completeFeeBy(rt.signer, 1000);
      const txHash = await rt.signer.sendTransaction(tx);
      if (rt.refreshBalance) await rt.refreshBalance().catch(() => undefined);
      return txHash;
    } finally {
      withdrawInProgress = false;
    }
  },

  /**
   * Return remaining balance to the account address (Account/Settings -> Details -> Cash out).
   */
  async cashOut(email: string): Promise<{ returnedShannons: string }> {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      throw new AppError('OFFLINE');
    }
    const current = readBalance(email);
    if ((await detectPaymentsMode()) === 'mock') {
      await wait(350);
      writeBalance(email, 0n);
      return { returnedShannons: current.toString() };
    }
    const rt = getKeyWayRuntime();
    if (!rt?.authenticated || !rt.closeChannel) {
      throw new AppError('UNAUTHENTICATED', 401);
    }
    // Close what the node really has, never zero the balance on a stale list.
    const channels = await rt.refreshChannels().catch(() => rt.channels);
    const ready = channels.filter((ch) => ch.status === 'ready');
    if (ready.length === 0) {
      writeBalance(email, sumSpendableChannels(channels));
      return { returnedShannons: '0' };
    }
    for (const ch of ready) {
      await rt.closeChannel(ch.id);
    }
    await rt.refreshChannels().catch(() => []);
    writeBalance(email, 0n);
    // Do not immediately turn the returned money back into channels.
    this.stopCreditWatcher();
    return { returnedShannons: current.toString() };
  },

  /**
   * Watches a signed-in account: CKB sent to the account address becomes spendable credit
   * by itself, and the visible balance follows the node. Returns a stop function.
   */
  startCreditWatcher(email: string): () => void {
    this.stopCreditWatcher();
    const tick = () => void watchTick(email);
    tick();
    watchTimer = window.setInterval(tick, WATCH_INTERVAL_MS);
    return () => this.stopCreditWatcher();
  },

  stopCreditWatcher(): void {
    if (watchTimer !== null) window.clearInterval(watchTimer);
    watchTimer = null;
  },

  /** Plain-language progress from background credit work, for toasts. */
  subscribeNotices(listener: NoticeListener): () => void {
    noticeListeners.add(listener);
    return () => {
      noticeListeners.delete(listener);
    };
  },

  subscribe(listener: BalanceListener): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};
