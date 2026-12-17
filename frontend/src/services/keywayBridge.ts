import type { Signer } from '@ckb-ccc/core';
import type { KeyWayChannel, KeyWayFiberNode, PaymentEstimate } from '@ckb-keyway/react';

/**
 * Runtime snapshot of the active @ckb-keyway/react hooks.
 * Kept strictly inside src/services/ so screens never import @ckb-keyway/react directly.
 */
export interface KeyWayRuntime {
  ready: boolean;
  authenticated: boolean;
  userId?: string;
  login: () => void;
  logout: () => Promise<void>;
  walletStatus: 'error' | 'ready' | 'disconnected' | 'loading';
  address?: string;
  signer?: Signer;
  onChainBalance?: bigint;
  refreshBalance?: () => Promise<bigint>;
  fiberStatus: 'running' | 'stopped' | 'error' | 'starting';
  fiberStartupStage?: string;
  startFiber: () => Promise<void>;
  stopFiber: () => Promise<void>;
  node?: KeyWayFiberNode;
  channels: KeyWayChannel[];
  refreshChannels: () => Promise<KeyWayChannel[]>;
  estimatePayment?: (params: { invoice: string }) => Promise<PaymentEstimate>;
  payInvoice?: (invoice: string) => Promise<unknown>;
  createInvoice?: (params: {
    amount: `0x${string}`;
    description?: string;
    expiry?: `0x${string}`;
  }) => Promise<{ invoice_address: string }>;
  closeChannel?: (channelId: `0x${string}`) => Promise<void>;
  openChannel?: (
    options?: { fundingAmount?: bigint; peer?: string },
    onProgress?: (stage: string) => void,
  ) => Promise<unknown>;
}

let runtime: KeyWayRuntime | null = null;
const runtimeListeners = new Set<(rt: KeyWayRuntime | null) => void>();

export function setKeyWayRuntime(next: KeyWayRuntime | null): void {
  runtime = next;
  runtimeListeners.forEach((fn) => fn(runtime));
}

export function getKeyWayRuntime(): KeyWayRuntime | null {
  return runtime;
}

export function subscribeKeyWayRuntime(fn: (rt: KeyWayRuntime | null) => void): () => void {
  runtimeListeners.add(fn);
  return () => {
    runtimeListeners.delete(fn);
  };
}
