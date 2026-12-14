import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { auth } from '../../services/auth';
import { isAppError } from '../../services/errors';

export function SignInOverlay() {
  const { activeOverlay, closeOverlay, handleSignedIn, isOnline } = useApp();
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendNotice, setResendNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (activeOverlay === 'signin') {
      setStep('email');
      setCode('');
      setError(null);
      setResendNotice(null);
      setBusy(false);
      setResending(false);
    }
  }, [activeOverlay]);

  if (activeOverlay !== 'signin') return null;

  async function onSubmitEmail(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setResendNotice(null);
    if (!isOnline) {
      setError('You’re offline. Check your connection and try again.');
      return;
    }
    setBusy(true);
    try {
      const { normalizedEmail } = await auth.requestLoginCode(email);
      setEmail(normalizedEmail);
      setStep('code');
    } catch (err) {
      setError(isAppError(err) ? err.userMessage : 'Enter a valid email address.');
    } finally {
      setBusy(false);
    }
  }

  async function onResendCode() {
    setError(null);
    setResendNotice(null);
    if (!isOnline) {
      setError('You’re offline. Check your connection and try again.');
      return;
    }
    setResending(true);
    try {
      await auth.requestLoginCode(email);
      setCode('');
      setResendNotice('Sent a new 6-digit code. Check your inbox and spam folder.');
    } catch (err) {
      setError(isAppError(err) ? err.userMessage : 'We couldn’t resend the code right now.');
    } finally {
      setResending(false);
    }
  }

  async function onSubmitCode(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!isOnline) {
      setError('You’re offline. Check your connection and try again.');
      return;
    }
    setBusy(true);
    try {
      const session = await auth.verifyLoginCode(email, code);
      handleSignedIn(session);
    } catch (err) {
      setError(isAppError(err) ? err.userMessage : 'Enter the 6-digit code from your email.');
    } finally {
      setBusy(false);
    }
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
              {step === 'email' ? 'Sign in to continue' : 'Check your email'}
            </h2>
            <p className="muted" style={{ margin: '6px 0 0', fontSize: 14 }}>
              {step === 'email'
                ? 'We’ll send a one-time code and add starter credit so you can read on right away.'
                : `Enter the 6-digit code we sent to ${email}.`}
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

        {step === 'email' ? (
          <form onSubmit={onSubmitEmail} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="field">
              <label htmlFor="signin-email" className="field-label">
                Email address
              </label>
              <input
                id="signin-email"
                type="email"
                className="input"
                autoComplete="email"
                autoFocus
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
              {error && <div className="field-error">{error}</div>}
            </div>
            <button type="submit" className="btn btn-primary btn-full" disabled={busy}>
              {busy ? 'Sending code…' : 'Send code'}
            </button>
          </form>
        ) : (
          <form onSubmit={onSubmitCode} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="field">
              <label htmlFor="signin-code" className="field-label">
                One-time code
              </label>
              <input
                id="signin-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                autoFocus
                maxLength={6}
                required
                className="input tabular"
                style={{ letterSpacing: '0.24em', fontSize: 20, textAlign: 'center' }}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/[^\d]/g, '').slice(0, 6))}
                placeholder="000000"
              />
              <span className="field-hint">
                {resendNotice ?? 'You can keep reading while your balance finishes getting ready.'}
              </span>
              {error && <div className="field-error">{error}</div>}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <button type="submit" className="btn btn-primary btn-full" disabled={busy || code.length < 6}>
                {busy ? 'Signing in…' : 'Continue'}
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-full"
                disabled={resending || busy}
                onClick={() => void onResendCode()}
              >
                {resending ? 'Sending a new code…' : 'Resend code'}
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-full"
                onClick={() => {
                  setStep('email');
                  setCode('');
                  setError(null);
                  setResendNotice(null);
                }}
              >
                Use a different email
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
