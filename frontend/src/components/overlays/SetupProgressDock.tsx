import { CheckCircle2, Loader2, RefreshCw, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { SetupStage } from '../../types/models';

const STAGES: Array<{ key: SetupStage; label: string }> = [
  { key: 'signed_in', label: 'Signed in' },
  { key: 'starter_credit', label: 'Adding starter credit' },
  { key: 'preparing_balance', label: 'Getting your balance ready' },
  { key: 'ready', label: 'Ready' },
];

const ORDER: Record<SetupStage, number> = {
  idle: -1,
  signed_in: 0,
  starter_credit: 1,
  preparing_balance: 2,
  ready: 3,
  slow: 2,
  error: 1,
};

export function SetupProgressDock() {
  const { setupStage, setupSlow, setupError, retrySetup, dismissSetupNotice } = useApp();

  if (setupStage === 'idle') return null;

  const activeIdx = ORDER[setupStage] ?? 0;
  const currentLabel =
    setupStage === 'error'
      ? setupError || 'We couldn’t finish getting your balance ready.'
      : setupSlow
        ? 'This is taking longer than usual. You can keep reading, or try again.'
        : STAGES[Math.min(activeIdx, STAGES.length - 1)]?.label ?? 'Getting your balance ready';

  return (
    <aside className="setup-dock" role="status" aria-live="polite" aria-label="Account setup progress">
      <div className="setup-dock-top">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {setupStage === 'ready' ? (
            <CheckCircle2 size={18} color="#6ee7b7" aria-hidden="true" />
          ) : setupStage !== 'error' ? (
            <Loader2
              size={18}
              aria-hidden="true"
              style={{ animation: 'spin 1s linear infinite', flexShrink: 0 }}
            />
          ) : null}
          <span>{currentLabel}</span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {(setupSlow || setupStage === 'error') && (
            <button
              type="button"
              className="btn btn-sm"
              style={{ background: '#faf8f4', color: '#181715' }}
              onClick={retrySetup}
            >
              <RefreshCw size={13} aria-hidden="true" />
              Try again
            </button>
          )}
          {(setupStage === 'ready' || setupStage === 'error') && (
            <button
              type="button"
              onClick={dismissSetupNotice}
              aria-label="Dismiss progress bar"
              style={{
                background: 'transparent',
                border: 'none',
                color: '#d6d3d1',
                padding: 4,
                display: 'inline-flex',
              }}
            >
              <X size={16} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {setupStage !== 'error' && (
        <div className="setup-steps">
          {STAGES.map((stage, idx) => {
            const cls =
              idx < activeIdx
                ? 'setup-step done'
                : idx === activeIdx
                  ? 'setup-step active'
                  : 'setup-step';
            return (
              <div key={stage.key} className={cls}>
                <div className="setup-step-bar" />
                <span>{stage.label}</span>
              </div>
            );
          })}
        </div>
      )}

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </aside>
  );
}
