import { useEffect, useState } from 'react';
import { Mail, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { auth } from '../../services/auth';

export function SignInOverlay() {
  const { activeOverlay, closeOverlay, isOnline } = useApp();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (activeOverlay === 'signin') {
      setError(null);
    }
  }, [activeOverlay]);

  if (activeOverlay !== 'signin') return null;

  function handleContinue() {
    setError(null);
    if (!isOnline) {
      setError('You’re offline. Check your connection and try again.');
      return;
    }
    const opened = auth.openProviderSignIn();
    if (!opened) {
      setError('Sign-in is still getting ready. Try again in a moment.');
      return;
    }
    closeOverlay();
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="signin-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeOverlay();
      }}
    >
      <div className="modal-panel">
        <div className="modal-header">
          <div>
            <h2 id="signin-title" className="modal-title">
              Sign in to continue
            </h2>
            <p className="muted" style={{ margin: '6px 0 0', fontSize: 14, lineHeight: 1.5 }}>
              We’ll email you a one-time code and add starter credit so you can read on right away.
            </p>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={closeOverlay}
            aria-label="Close sign-in dialog"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {error && (
            <div className="field-error" role="alert">
              {error}
            </div>
          )}
          <button
            type="button"
            className="btn btn-primary btn-full"
            onClick={handleContinue}
          >
            <Mail size={15} aria-hidden="true" />
            Continue with email
          </button>
        </div>
      </div>
    </div>
  );
}
