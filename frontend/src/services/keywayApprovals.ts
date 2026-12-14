import type {
  ApproveBackupChange,
  ApproveCkbMessage,
  ApproveCkbTransaction,
  ApproveDailyLimit,
  ApproveFiberChannelClose,
  ApproveFiberChannelOpen,
  ApproveFiberChannelSettings,
  ApproveFiberPeer,
  ApproveRecovery,
  BackupChangePreview,
  FiberChannelClosePreview,
  FiberChannelOpenPreview,
  FiberChannelSettingsPreview,
  FiberPeerPreview,
  MessagePreview,
  RecoveryPreview,
  SendLimitOffer,
  TransactionPreview,
} from '@ckb-keyway/react';

export type KeyWayApprovalPrompt =
  | {
      kind: 'channelOpen';
      preview: FiberChannelOpenPreview;
      resolve: (approved: boolean) => void;
    }
  | {
      kind: 'channelClose';
      preview: FiberChannelClosePreview;
      resolve: (approved: boolean) => void;
    }
  | {
      kind: 'peerConnect';
      preview: FiberPeerPreview;
      resolve: (approved: boolean) => void;
    }
  | {
      kind: 'channelSettings';
      preview: FiberChannelSettingsPreview;
      resolve: (approved: boolean) => void;
    }
  | {
      kind: 'transaction';
      preview: TransactionPreview;
      resolve: (approved: boolean) => void;
    }
  | {
      kind: 'message';
      preview: MessagePreview;
      resolve: (approved: boolean) => void;
    }
  | {
      kind: 'dailyLimit';
      offer: SendLimitOffer;
      resolve: (limitShannons: bigint | null) => void;
    }
  | {
      kind: 'recovery';
      preview: RecoveryPreview;
      resolve: (approved: boolean) => void;
    }
  | {
      kind: 'backupChange';
      preview: BackupChangePreview;
      resolve: (approved: boolean) => void;
    };

type Listener = (current: KeyWayApprovalPrompt | null) => void;

const queue: KeyWayApprovalPrompt[] = [];
const listeners = new Set<Listener>();

function emit() {
  const current = queue[0] ?? null;
  listeners.forEach((fn) => fn(current));
}

function enqueueBoolean(
  build: (resolve: (approved: boolean) => void) => KeyWayApprovalPrompt,
): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    const wrapped = (approved: boolean) => {
      const idx = queue.indexOf(prompt);
      if (idx >= 0) queue.splice(idx, 1);
      emit();
      resolve(approved);
    };
    const prompt = build(wrapped);
    queue.push(prompt);
    emit();
  });
}

function enqueueDailyLimit(offer: SendLimitOffer): Promise<bigint | null> {
  return new Promise<bigint | null>((resolve) => {
    const wrapped = (limitShannons: bigint | null) => {
      const idx = queue.indexOf(prompt);
      if (idx >= 0) queue.splice(idx, 1);
      emit();
      resolve(limitShannons);
    };
    const prompt: KeyWayApprovalPrompt = {
      kind: 'dailyLimit',
      offer,
      resolve: wrapped,
    };
    queue.push(prompt);
    emit();
  });
}

export function getActiveApprovalPrompt(): KeyWayApprovalPrompt | null {
  return queue[0] ?? null;
}

export function subscribeApprovalPrompts(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const approveFiberChannelOpen: ApproveFiberChannelOpen = (preview) =>
  enqueueBoolean((resolve) => ({ kind: 'channelOpen', preview, resolve }));

const approveFiberChannelClose: ApproveFiberChannelClose = (preview) =>
  enqueueBoolean((resolve) => ({ kind: 'channelClose', preview, resolve }));

const approveFiberPeerConnect: ApproveFiberPeer = (preview) =>
  enqueueBoolean((resolve) => ({ kind: 'peerConnect', preview, resolve }));

const approveFiberChannelSettings: ApproveFiberChannelSettings = (preview) =>
  enqueueBoolean((resolve) => ({ kind: 'channelSettings', preview, resolve }));

const approveCkbTransaction: ApproveCkbTransaction = (preview) =>
  enqueueBoolean((resolve) => ({ kind: 'transaction', preview, resolve }));

const approveCkbMessage: ApproveCkbMessage = (preview) =>
  enqueueBoolean((resolve) => ({ kind: 'message', preview, resolve }));

const approveDailyLimit: ApproveDailyLimit = (offer) => enqueueDailyLimit(offer);

const approveRecovery: ApproveRecovery = (preview) =>
  enqueueBoolean((resolve) => ({ kind: 'recovery', preview, resolve }));

const approveBackupChange: ApproveBackupChange = (preview) =>
  enqueueBoolean((resolve) => ({ kind: 'backupChange', preview, resolve }));

/**
 * Custom plain-language UI overrides for every supported KeyWayProvider approval dialog.
 * Note: approveFiberPayment is intentionally omitted so unlocks and chat payments stay popup-free.
 */
export const keywayApprovalHandlers = {
  approveFiberChannelOpen,
  approveFiberChannelClose,
  approveFiberPeerConnect,
  approveFiberChannelSettings,
  approveCkbTransaction,
  approveCkbMessage,
  approveDailyLimit,
  approveRecovery,
  approveBackupChange,
};
