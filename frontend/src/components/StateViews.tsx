import React from 'react';
import { AlertCircle, BookOpen, RefreshCw, WifiOff } from 'lucide-react';

export function LoadingState({ lines = 3 }: { lines?: number }) {
  return (
    <div className="skeleton-stack" aria-busy="true" aria-label="Loading">
      <div className="skeleton-box" style={{ height: 34, width: '58%' }} />
      <div className="skeleton-box" style={{ height: 18, width: '36%' }} />
      {Array.from({ length: lines }).map((_, idx) => (
        <div
          key={idx}
          className="skeleton-box"
          style={{ height: idx === 0 ? 110 : 88, width: '100%' }}
        />
      ))}
    </div>
  );
}

export function OfflineState({ onRetry }: { onRetry?: () => void }) {
  return (
    <div className="state-card" role="status">
      <div className="state-icon warn">
        <WifiOff size={20} aria-hidden="true" />
      </div>
      <h2 className="state-title">You’re offline</h2>
      <p className="state-desc">
        Check your internet connection and try again when you’re back online.
      </p>
      {onRetry && (
        <button type="button" className="btn btn-secondary" onClick={onRetry}>
          <RefreshCw size={15} aria-hidden="true" />
          Try again
        </button>
      )}
    </div>
  );
}

export function ErrorState({
  title = 'We couldn’t load this page',
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="state-card" role="alert">
      <div className="state-icon danger">
        <AlertCircle size={20} aria-hidden="true" />
      </div>
      <h2 className="state-title">{title}</h2>
      <p className="state-desc">{message}</p>
      {onRetry && (
        <button type="button" className="btn btn-primary" onClick={onRetry}>
          <RefreshCw size={15} aria-hidden="true" />
          Try again
        </button>
      )}
    </div>
  );
}

export function EmptyState({
  title,
  message,
  action,
}: {
  title: string;
  message: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="state-card">
      <div className="state-icon">
        <BookOpen size={20} aria-hidden="true" />
      </div>
      <h2 className="state-title">{title}</h2>
      <p className="state-desc">{message}</p>
      {action}
    </div>
  );
}
