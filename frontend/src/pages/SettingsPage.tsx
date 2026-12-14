import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ChevronDown, ChevronRight, Copy } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { auth } from '../services/auth';
import { isAppError } from '../services/errors';
import { UserAvatar } from '../components/UserAvatar';
import { formatCredits } from '../utils/credits';
import { bumpAvatarVariant } from '../utils/identity';

export function SettingsPage() {
  const { session, balanceCredits, theme, setTheme, openCredit, signOut, cashOut, showToast } =
    useApp();

  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [cashingOut, setCashingOut] = useState(false);

  function startEditingName() {
    if (!session) return;
    setNameDraft(session.displayName);
    setNameError(null);
    setEditingName(true);
  }

  function handleSaveDisplayName(e: React.FormEvent) {
    e.preventDefault();
    try {
      auth.updateDisplayName(nameDraft);
      setEditingName(false);
      setNameError(null);
      showToast('Display name updated.', 'success');
    } catch (err) {
      setNameError(isAppError(err) ? err.userMessage : 'Enter a valid display name.');
    }
  }

  function handleRegenerateAvatar() {
    if (!session) return;
    bumpAvatarVariant(session.email);
  }

  async function handleCopyAddress() {
    if (!session) return;
    try {
      await navigator.clipboard.writeText(session.accountAddress);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      showToast('Couldn’t copy the address.', 'error');
    }
  }

  async function handleCashOut() {
    setCashingOut(true);
    try {
      await cashOut();
    } catch (err) {
      showToast(
        isAppError(err) ? err.userMessage : 'We couldn’t complete that. Try again.',
        'error',
      );
    } finally {
      setCashingOut(false);
    }
  }

  return (
    <section className="page-section">
      <div className="reading-wrap">
        <div className="settings-panel">
          {session && (
            <div className="settings-row settings-row-id">
              <UserAvatar seed={session.email} size={52} label={session.displayName} />
              <div style={{ minWidth: 0 }}>
                <div className="profile-top-name" style={{ fontSize: 17 }}>
                  {session.displayName}
                </div>
                <div className="profile-top-sub">{session.email}</div>
              </div>
            </div>
          )}

          {session && (
            <>
              <div className="settings-row">
                <div>
                  <h3>Display name</h3>
                  <p>Shown around Pennyread on your profile and published pieces.</p>
                </div>

                {editingName ? (
                  <form className="inline-name-form" onSubmit={handleSaveDisplayName}>
                    <input
                      type="text"
                      className="input inline-name-input"
                      value={nameDraft}
                      maxLength={40}
                      autoFocus
                      aria-label="Display name"
                      onChange={(e) => {
                        setNameDraft(e.target.value);
                        if (nameError) setNameError(null);
                      }}
                    />
                    <button type="submit" className="btn btn-primary btn-sm">
                      Save
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => {
                        setEditingName(false);
                        setNameError(null);
                      }}
                    >
                      Cancel
                    </button>
                    {nameError && (
                      <span className="field-error" style={{ width: '100%' }}>
                        {nameError}
                      </span>
                    )}
                  </form>
                ) : (
                  <span className="settings-saved-name">
                    <span>{session.displayName}</span>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={startEditingName}
                    >
                      Change
                    </button>
                  </span>
                )}
              </div>

              <div className="settings-row">
                <div>
                  <h3>Avatar</h3>
                  <p>Generated from your account. Regenerate for a new pattern.</p>
                </div>
                <span className="settings-avatar-pick">
                  <UserAvatar seed={session.email} size={42} label={session.displayName} />
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={handleRegenerateAvatar}
                  >
                    Regenerate
                  </button>
                </span>
              </div>
            </>
          )}

          <div className="settings-row">
            <div>
              <h3>Appearance</h3>
              <p>Light or dark.</p>
            </div>
            <div className="settings-chip-row" role="radiogroup" aria-label="Theme">
              <button
                type="button"
                role="radio"
                aria-checked={theme === 'light'}
                className={`settings-chip${theme === 'light' ? ' active' : ''}`}
                onClick={() => setTheme('light')}
              >
                Light
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={theme === 'dark'}
                className={`settings-chip${theme === 'dark' ? ' active' : ''}`}
                onClick={() => setTheme('dark')}
              >
                Dark
              </button>
            </div>
          </div>

          {session ? (
            <>
              <div className="settings-row">
                <div>
                  <h3>Balance</h3>
                  <p className="tabular">
                    {formatCredits(balanceCredits)} available for unlocks and live chats.
                  </p>
                </div>
                <button type="button" className="btn btn-secondary btn-sm" onClick={openCredit}>
                  Balance details
                </button>
              </div>

              <div
                className="settings-row"
                style={{ flexDirection: 'column', alignItems: 'stretch', gap: 0 }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 16,
                  }}
                >
                  <div>
                    <h3>Account details</h3>
                    <p>View your account address or return your remaining balance.</p>
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    aria-expanded={detailsOpen}
                    onClick={() => setDetailsOpen((prev) => !prev)}
                  >
                    <span>{detailsOpen ? 'Hide' : 'Details'}</span>
                    {detailsOpen ? (
                      <ChevronDown size={14} aria-hidden="true" />
                    ) : (
                      <ChevronRight size={14} aria-hidden="true" />
                    )}
                  </button>
                </div>

                {detailsOpen && (
                  <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <div className="settings-addr-box" style={{ marginTop: 0 }}>
                      <code className="mono" style={{ fontSize: 12, flex: 1 }}>
                        {session.accountAddress}
                      </code>
                      <button
                        type="button"
                        className="icon-btn"
                        onClick={handleCopyAddress}
                        aria-label="Copy account address"
                      >
                        {copied ? (
                          <Check size={14} aria-hidden="true" />
                        ) : (
                          <Copy size={14} aria-hidden="true" />
                        )}
                      </button>
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 12,
                        flexWrap: 'wrap',
                      }}
                    >
                      <span className="quiet" style={{ fontSize: 12 }}>
                        Returns your remaining balance to your account address.
                      </span>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={cashingOut || balanceCredits === 0}
                        onClick={handleCashOut}
                      >
                        {cashingOut ? 'Returning credit...' : 'Cash out'}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="settings-row">
                <div>
                  <h3>Session</h3>
                  <p>Sign out of Pennyread on this device.</p>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => void signOut()}
                >
                  Sign out
                </button>
              </div>
            </>
          ) : (
            <div className="settings-row">
              <div>
                <h3>Account</h3>
                <p>Sign in to manage your balance, receipts, and publishing.</p>
              </div>
              <Link to="/login" state={{ from: '/settings' }} className="btn btn-primary btn-sm">
                Log in
              </Link>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
