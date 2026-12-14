import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, Check, Mail, Moon, Sun } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { auth } from '../services/auth';

const LOGIN_HILL_URL =
  'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261204_011352_4b303e86-b02b-4b54-b032-b156a30b93df.png&w=1600&q=88';

interface LoginLocationState {
  from?: string;
}

export function LoginPage() {
  const { session, isOnline, theme, toggleTheme } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const state = (location.state as LoginLocationState | null) ?? null;
  const destination = state?.from || '/explore';

  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (session) {
      navigate(destination, { replace: true });
    }
  }, [destination, navigate, session]);

  function handleContinueWithEmail() {
    setError(null);
    if (!isOnline) {
      setError('You’re offline. Check your connection and try again.');
      return;
    }
    const opened = auth.openProviderSignIn();
    if (!opened) {
      setError('Sign-in is still getting ready. Try again in a moment.');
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

      {/* Right Auth Panel */}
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
            Sign in
          </p>
          <h2 className="h1-page" style={{ fontSize: 'clamp(30px, 3.6vw, 40px)' }}>
            Welcome to Pennyread
          </h2>
          <p className="muted" style={{ margin: '10px 0 28px', fontSize: 15, lineHeight: 1.55 }}>
            Sign in with a one-time code sent to your email. No passwords, and your starter credit
            is added automatically.
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <button
              type="button"
              className="btn btn-primary btn-lg btn-full"
              onClick={handleContinueWithEmail}
            >
              <Mail size={16} aria-hidden="true" />
              Continue with email
            </button>

            {error && (
              <div className="field-error" role="alert">
                {error}
              </div>
            )}

            <p className="quiet" style={{ margin: '4px 0 0', fontSize: 13, lineHeight: 1.5 }}>
              Every opening section is free to read even before you sign in.{' '}
              <Link to="/explore" style={{ color: 'var(--ink)', textDecoration: 'underline', textUnderlineOffset: 3 }}>
                Browse pieces
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
