import { useEffect, useState } from 'react';
import { ShieldCheck, X } from 'lucide-react';
import {
  getActiveApprovalPrompt,
  subscribeApprovalPrompts,
  type KeyWayApprovalPrompt,
} from '../../services/keywayApprovals';
import {
  creditsToShannons,
  formatCredits,
  shannonsToCredits,
} from '../../utils/credits';

function wholeCreditsFromDecimalString(raw: string | undefined): number {
  if (!raw) return 0;
  const num = Number.parseFloat(raw);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.max(1, Math.round(num));
}

export function KeyWayApprovalOverlay() {
  const [prompt, setPrompt] = useState<KeyWayApprovalPrompt | null>(() =>
    getActiveApprovalPrompt(),
  );
  const [limitInput, setLimitInput] = useState('');
  const [limitError, setLimitError] = useState<string | null>(null);

  useEffect(() => {
    return subscribeApprovalPrompts((next) => {
      setPrompt(next);
      setLimitError(null);
      if (next?.kind === 'dailyLimit') {
        const offeredCredits = Math.max(1, shannonsToCredits(next.offer.ckb));
        setLimitInput(String(offeredCredits));
      } else {
        setLimitInput('');
      }
    });
  }, []);

  useEffect(() => {
    if (!prompt) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (prompt.kind === 'dailyLimit') {
          prompt.resolve(null);
        } else {
          prompt.resolve(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [prompt]);

  if (!prompt) return null;

  function handleCancel() {
    if (!prompt) return;
    if (prompt.kind === 'dailyLimit') {
      prompt.resolve(null);
    } else {
      prompt.resolve(false);
    }
  }

  function handleDailyLimitSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!prompt || prompt.kind !== 'dailyLimit') return;
    const trimmed = limitInput.trim();
    if (!/^\d+$/.test(trimmed)) {
      setLimitError('Enter a whole number of credits.');
      return;
    }
    const parsed = Number.parseInt(trimmed, 10);
    if (!Number.isFinite(parsed) || parsed < 1) {
      setLimitError('Choose at least 1 credit.');
      return;
    }
    prompt.resolve(BigInt(creditsToShannons(parsed)));
  }

  let title = 'Confirm action';
  let description = 'Review and confirm this update to your Pennyread account.';
  let detailLabel: string | null = null;
  let detailValue: string | null = null;
  let confirmLabel = 'Confirm';

  switch (prompt.kind) {
    case 'channelOpen': {
      const credits = wholeCreditsFromDecimalString(prompt.preview.amountCkb);
      title = 'Prepare your instant balance';
      description =
        'Set aside credit for one-tap section unlocks and live chats. You can return unused credit to your account at any time.';
      detailLabel = 'Amount to prepare';
      detailValue = formatCredits(credits);
      confirmLabel = 'Prepare balance';
      break;
    }
    case 'channelClose': {
      const credits = shannonsToCredits(prompt.preview.returning);
      title = 'Return credit to your account';
      description = prompt.preview.force
        ? 'Your remaining credit will return to your account after a brief settlement period.'
        : 'Your remaining reading credit will return directly to your account address.';
      detailLabel = 'Returning';
      detailValue = formatCredits(credits);
      confirmLabel = 'Return credit';
      break;
    }
    case 'peerConnect': {
      const isDisconnect = prompt.preview.action === 'disconnect';
      title = isDisconnect ? 'Disconnect instant balance' : 'Connect instant balance';
      description = isDisconnect
        ? 'Your instant reading balance will pause until reconnected.'
        : 'Connect your instant reading balance so unlocks and live chats work with one tap.';
      confirmLabel = isDisconnect ? 'Disconnect' : 'Connect';
      break;
    }
    case 'channelSettings': {
      title = 'Update balance settings';
      description = 'Apply updated delivery settings to your instant reading balance.';
      confirmLabel = 'Apply update';
      break;
    }
    case 'transaction': {
      const credits = wholeCreditsFromDecimalString(prompt.preview.sendingCkb);
      title = 'Confirm balance transfer';
      description = 'Approve this update on your Pennyread account.';
      if (credits > 0) {
        detailLabel = 'Amount';
        detailValue = formatCredits(credits);
      }
      confirmLabel = 'Approve';
      break;
    }
    case 'message': {
      title = 'Confirm account check';
      description = 'Approve this verification message from your Pennyread account.';
      detailLabel = 'Message';
      detailValue =
        prompt.preview.message.length > 160
          ? `${prompt.preview.message.slice(0, 160)}…`
          : prompt.preview.message;
      confirmLabel = 'Approve';
      break;
    }
    case 'dailyLimit': {
      title = 'Protect your daily spending';
      description =
        'Choose a daily credit limit. Transfers above this amount will ask for a quick confirmation code from your email.';
      confirmLabel = 'Save limit';
      break;
    }
    case 'recovery': {
      title = 'Turn on account recovery';
      description = `Enable backup recovery with ${prompt.preview.backups.length} ${
        prompt.preview.backups.length === 1 ? 'backup' : 'backups'
      }. A confirmation code will be emailed to you next.`;
      confirmLabel = 'Continue';
      break;
    }
    case 'backupChange': {
      const adding = prompt.preview.change === 'add';
      title = adding ? 'Add recovery backup' : 'Remove recovery backup';
      description = adding
        ? `Add "${prompt.preview.backup.label}" as a backup for your account. A confirmation code will be emailed to you next.`
        : `Remove "${prompt.preview.backup.label}" from your account backups. A confirmation code will be emailed to you next.`;
      confirmLabel = adding ? 'Add backup' : 'Remove backup';
      break;
    }
  }

  return (
    <div
      className="modal-backdrop"
      style={{ zIndex: 200 }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="kw-approval-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleCancel();
      }}
    >
      <div className="modal-panel" style={{ maxWidth: 440 }}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <ShieldCheck size={19} color="var(--accent)" aria-hidden="true" />
            <h2 id="kw-approval-title" className="modal-title" style={{ fontSize: 19 }}>
              {title}
            </h2>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={handleCancel}
            aria-label="Cancel"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <p className="muted" style={{ margin: '0 0 16px', fontSize: 14, lineHeight: 1.55 }}>
          {description}
        </p>

        {detailLabel && detailValue && (
          <div
            style={{
              padding: '14px 16px',
              borderRadius: 12,
              background: 'var(--surface-muted)',
              marginBottom: 18,
            }}
          >
            <div className="quiet" style={{ fontSize: 12, marginBottom: 4 }}>
              {detailLabel}
            </div>
            <div className="tabular" style={{ fontSize: 16, color: 'var(--ink)', wordBreak: 'break-word' }}>
              {detailValue}
            </div>
          </div>
        )}

        {prompt.kind === 'dailyLimit' ? (
          <form onSubmit={handleDailyLimitSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="field">
              <label htmlFor="daily-limit-input" className="field-label">
                Daily limit (whole credits)
              </label>
              <input
                id="daily-limit-input"
                type="text"
                inputMode="numeric"
                className="input tabular"
                autoFocus
                value={limitInput}
                onChange={(e) => {
                  setLimitInput(e.target.value.replace(/[^\d]/g, ''));
                  if (limitError) setLimitError(null);
                }}
              />
              {limitError && <div className="field-error">{limitError}</div>}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn btn-ghost" onClick={handleCancel}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary">
                {confirmLabel}
              </button>
            </div>
          </form>
        ) : (
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn btn-ghost" onClick={handleCancel}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => prompt.resolve(true)}
            >
              {confirmLabel}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
