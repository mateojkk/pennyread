import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, Check, Moon, Sun } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { auth } from '../services/auth';
import { isAppError } from '../services/errors';

const LOGIN_HILL_URL =
  'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261204_011352_4b303e86-b02b-4b54-b032-b156a30b93df.png&w=1600&q=88';

interface LoginLocationState {
  from?: string;
}

export function LoginPage() {
  const { session, isOnline, theme, toggleTheme, handleSignedIn } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const state = (location.state as LoginLocationState | null) ?? null;
  const destination = state?.from || '/explore';

  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendNotice, setResendNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (session) {
      navigate(destination, { replace: true });
    }
  }, [destination, navigate, session]);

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
      const signedIn = await auth.verifyLoginCode(email, code);
      handleSignedIn(signedIn);
      navigate(destination, { replace: true });
    } catch (err) {
      setError(isAppError(err) ? err.userMessage : 'Enter the 6-digit code from your email.');
    } finally {
      setBusy(false);
    }
  }

  const themeLabel = theme === 'dark' ? 'Light mode' : 'Dark mode';

  return (
    <div className="glp-login-page">
      {/* Left Royal-Blue Editorial Panel */}
      <div className="glp-login-visual">
        <div className="glp-uc-dots" aria-hidden="true" />
        <img src={LOGIN_HILL_URL} alt="" aria-hidden="true" className="glp-login-grass" />
        <div className="glp-login-visual-fade" aria-hidden="true" />

        <div className="glp-login-visual-inner">
          <div className="glp-login-pitch">
            <h1 className="glp-login-h1">
              Read what you want,
              <br />
              pay by the section
            </h1>
            <p className="glp-login-pitch-sub">
              Sign in once with your email. Starter credit is added automatically so you can open
              sections in one tap and chat live with authors and tutors.
            </p>

            <ul className="glp-login-points">
              <li>
                <Check size={15} aria-hidden="true" />
                <span>Every first section is free</span>
              </li>
              <li>
                <Check size={15} aria-hidden="true" />
                <span>One-tap unlocks with no popups</span>
              </li>
              <li>
                <Check size={15} aria-hidden="true" />
                <span>Spending limits on every live chat</span>
              </li>
            </ul>
          </div>
        </div>
      </div>

      {/* Right Auth Form Panel */}
      <div className="glp-login-form-pane">
        <div className="glp-login-topbar">
          <Link to="/" className="btn btn-ghost btn-sm" style={{ marginLeft: -12 }}>
            <ArrowLeft size={15} aria-hidden="true" />
            Back to home
          </Link>

          <button
            type="button"
            className="theme-icon-btn"
            onClick={toggleTheme}
            aria-label={`Switch to ${themeLabel.toLowerCase()}`}
            title={themeLabel}
          >
            {theme === 'dark' ? (
              <Sun size={16} aria-hidden="true" />
            ) : (
              <Moon size={16} aria-hidden="true" />
            )}
          </button>
        </div>

        <div className="glp-login-card">
          <div className="glp-login-mobile-brand">
            <Link to="/" className="brand-link">
              Pennyread
            </Link>
          </div>

          <p className="eyebrow" style={{ marginBottom: 8 }}>
            {step === 'email' ? 'Sign in' : 'Verify email'}
          </p>
          <h2 className="h1-page" style={{ fontSize: 'clamp(30px, 3.6vw, 40px)' }}>
            {step === 'email' ? 'Welcome to Pennyread' : 'Enter your 6-digit code'}
          </h2>
          <p className="muted" style={{ margin: '10px 0 28px', fontSize: 15, lineHeight: 1.55 }}>
            {step === 'email'
              ? 'Enter your email address to get a one-time code and start reading right away.'
              : `We sent a 6-digit code to ${email}.`}
          </p>

          {step === 'email' ? (
            <form onSubmit={onSubmitEmail} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              <div className="field">
                <label htmlFor="login-email" className="field-label">
                  Email address
                </label>
                <input
                  id="login-email"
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

              <button type="submit" className="btn btn-primary btn-lg btn-full" disabled={busy}>
                {busy ? 'Sending code...' : 'Continue with email'}
              </button>
            </form>
          ) : (
            <form onSubmit={onSubmitCode} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              <div className="field">
                <label htmlFor="login-code" className="field-label">
                  One-time code
                </label>
                <input
                  id="login-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  autoFocus
                  maxLength={6}
                  required
                  className="input tabular"
                  style={{ letterSpacing: '0.26em', fontSize: 22, textAlign: 'center' }}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/[^\d]/g, '').slice(0, 6))}
                  placeholder="000000"
                />
                <span className="field-hint">
                  {resendNotice ?? 'Your starter credit gets ready in the background while you read.'}
                </span>
                {error && <div className="field-error">{error}</div>}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <button
                  type="submit"
                  className="btn btn-primary btn-lg btn-full"
                  disabled={busy || code.length < 6}
                >
                  {busy ? 'Signing in...' : 'Sign in'}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-full"
                  disabled={resending || busy}
                  onClick={() => void onResendCode()}
                >
                  {resending ? 'Sending a new code...' : 'Resend code'}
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
    </div>
  );
}
