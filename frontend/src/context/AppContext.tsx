import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { AuthSession, PieceDetail, SetupStage } from '../types/models';
import { auth } from '../services/auth';
import { isAppError } from '../services/errors';
import { fiber } from '../services/fiber';
import { shannonsToCredits } from '../utils/credits';

export type OverlayKind = 'none' | 'signin' | 'credit' | 'account' | 'chat-start';
export type ThemeMode = 'light' | 'dark';

export interface ToastMessage {
  id: number;
  message: string;
  tone: 'neutral' | 'success' | 'warning' | 'error';
}

interface AppContextValue {
  session: AuthSession | null;
  balanceShannons: string;
  balanceCredits: number;
  isOnline: boolean;
  setupStage: SetupStage;
  setupSlow: boolean;
  setupError: string | null;
  activeOverlay: OverlayKind;
  chatStartPiece: PieceDetail | null;
  toast: ToastMessage | null;
  theme: ThemeMode;
  setTheme: (mode: ThemeMode) => void;
  toggleTheme: () => void;
  openSignIn: (onComplete?: (session: AuthSession) => void | Promise<void>) => void;
  openCredit: () => void;
  openAccount: () => void;
  openChatStart: (piece: PieceDetail) => void;
  closeOverlay: () => void;
  requireReadyAccount: (action: (session: AuthSession) => void | Promise<void>) => void;
  handleSignedIn: (session: AuthSession) => void;
  retrySetup: () => void;
  dismissSetupNotice: () => void;
  signOut: () => Promise<void>;
  cashOut: () => Promise<number>;
  showToast: (message: string, tone?: ToastMessage['tone']) => void;
  clearToast: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const SETUP_SLOW_MS = 90_000;
const THEME_KEY = 'pennyread.theme.v1';

function readInitialTheme(): ThemeMode {
  try {
    return localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(() => auth.getSession());
  const [balanceShannons, setBalanceShannons] = useState<string>(() =>
    fiber.getBalanceShannons(auth.getSession()?.email),
  );
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine,
  );
  const [setupStage, setSetupStage] = useState<SetupStage>('idle');
  const [setupSlow, setSetupSlow] = useState(false);
  const [setupError, setSetupError] = useState<string | null>(null);
  const [activeOverlay, setActiveOverlay] = useState<OverlayKind>('none');
  const [chatStartPiece, setChatStartPiece] = useState<PieceDetail | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [theme, setTheme] = useState<ThemeMode>(readInitialTheme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const pendingActionRef = useRef<((s: AuthSession) => void | Promise<void>) | null>(null);
  const slowTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const setupHideTimerRef = useRef<number | null>(null);

  const clearSlowTimer = () => {
    if (slowTimerRef.current !== null) {
      window.clearTimeout(slowTimerRef.current);
      slowTimerRef.current = null;
    }
  };

  const showToast = useCallback((message: string, tone: ToastMessage['tone'] = 'neutral') => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ id: Date.now(), message, tone });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 4200);
  }, []);

  const clearToast = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }, []);

  useEffect(() => {
    const unsubAuth = auth.subscribe((next) => {
      setSession(next);
      setBalanceShannons(fiber.getBalanceShannons(next?.email));
      if (!next) {
        setSetupStage('idle');
        setSetupSlow(false);
        setSetupError(null);
      }
    });
    const unsubFiber = fiber.subscribe((nextBal) => {
      setBalanceShannons(nextBal);
    });
    const unsubNotices = fiber.subscribeNotices((text) => showToast(text));
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      unsubAuth();
      unsubFiber();
      unsubNotices();
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      clearSlowTimer();
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      if (setupHideTimerRef.current !== null) window.clearTimeout(setupHideTimerRef.current);
    };
  }, []);

  const runSetupForSession = useCallback(
    async (targetSession: AuthSession) => {
      if (setupHideTimerRef.current !== null) {
        window.clearTimeout(setupHideTimerRef.current);
        setupHideTimerRef.current = null;
      }
      setSetupSlow(false);
      setSetupError(null);

      clearSlowTimer();
      slowTimerRef.current = window.setTimeout(() => {
        setSetupSlow(true);
      }, SETUP_SLOW_MS);

      try {
        const finalBalance = await fiber.setupAccount(targetSession, (stage) => {
          setSetupStage(stage);
        });
        clearSlowTimer();
        setSetupSlow(false);
        setBalanceShannons(finalBalance);

        const nextAction = pendingActionRef.current;
        pendingActionRef.current = null;
        if (nextAction) {
          void Promise.resolve(nextAction(targetSession));
        }

        setupHideTimerRef.current = window.setTimeout(() => {
          setSetupStage((cur) => (cur === 'ready' ? 'idle' : cur));
        }, 2800);
      } catch (err) {
        clearSlowTimer();
        setSetupSlow(false);
        setSetupStage('error');
        const msg = isAppError(err) ? err.userMessage : 'We couldn’t finish setting up your balance. Try again.';
        setSetupError(msg);
        showToast(msg, 'error');
      }
    },
    [showToast],
  );

  const openSignIn = useCallback((onComplete?: (s: AuthSession) => void | Promise<void>) => {
    pendingActionRef.current = onComplete ?? null;
    setActiveOverlay('signin');
  }, []);

  const openCredit = useCallback(() => {
    setActiveOverlay('credit');
  }, []);

  const openAccount = useCallback(() => {
    setActiveOverlay('account');
  }, []);

  const openChatStart = useCallback((piece: PieceDetail) => {
    setChatStartPiece(piece);
    setActiveOverlay('chat-start');
  }, []);

  const closeOverlay = useCallback(() => {
    setActiveOverlay('none');
  }, []);

  const handleSignedIn = useCallback(
    (signedInSession: AuthSession) => {
      setSession(signedInSession);
      setActiveOverlay('none');
      if (fiber.isReady(signedInSession.email)) {
        setBalanceShannons(fiber.getBalanceShannons(signedInSession.email));
        const nextAction = pendingActionRef.current;
        pendingActionRef.current = null;
        if (nextAction) {
          void Promise.resolve(nextAction(signedInSession));
        }
      } else {
        void runSetupForSession(signedInSession);
      }
    },
    [runSetupForSession],
  );

  const requireReadyAccount = useCallback(
    (action: (s: AuthSession) => void | Promise<void>) => {
      const current = auth.getSession();
      if (!current) {
        pendingActionRef.current = action;
        setActiveOverlay('signin');
        return;
      }
      if (!fiber.isReady(current.email)) {
        showToast('Preparing your balance… this can take a minute.', 'success');
        pendingActionRef.current = action;
        if (
          setupStage === 'idle' ||
          setupStage === 'error' ||
          setupStage === 'slow'
        ) {
          void runSetupForSession(current);
        }
        return;
      }
      void Promise.resolve(action(current));
    },
    [runSetupForSession, setupStage, showToast],
  );

  const retrySetup = useCallback(() => {
    const current = auth.getSession();
    if (current) {
      void runSetupForSession(current);
    }
  }, [runSetupForSession]);

  const dismissSetupNotice = useCallback(() => {
    setSetupStage('idle');
    setSetupSlow(false);
    setSetupError(null);
  }, []);

  const signOut = useCallback(async () => {
    await auth.signOut();
    pendingActionRef.current = null;
    setActiveOverlay('none');
    showToast('Signed out.');
  }, [showToast]);

  const cashOut = useCallback(async () => {
    const current = auth.getSession();
    if (!current) return 0;
    const res = await fiber.cashOut(current.email);
    const credits = shannonsToCredits(res.returnedShannons);
    showToast(
      credits > 0
        ? `Returned ${credits} ${credits === 1 ? 'credit' : 'credits'} to your account address.`
        : 'Your balance is already empty.',
      'success',
    );
    return credits;
  }, [showToast]);

  const balanceCredits = useMemo(() => shannonsToCredits(balanceShannons), [balanceShannons]);

  const value = useMemo<AppContextValue>(
    () => ({
      session,
      balanceShannons,
      balanceCredits,
      isOnline,
      setupStage,
      setupSlow,
      setupError,
      activeOverlay,
      chatStartPiece,
      toast,
      theme,
      setTheme,
      toggleTheme,
      openSignIn,
      openCredit,
      openAccount,
      openChatStart,
      closeOverlay,
      requireReadyAccount,
      handleSignedIn,
      retrySetup,
      dismissSetupNotice,
      signOut,
      cashOut,
      showToast,
      clearToast,
    }),
    [
      session,
      balanceShannons,
      balanceCredits,
      isOnline,
      setupStage,
      setupSlow,
      setupError,
      activeOverlay,
      chatStartPiece,
      toast,
      theme,
      setTheme,
      toggleTheme,
      openSignIn,
      openCredit,
      openAccount,
      openChatStart,
      closeOverlay,
      requireReadyAccount,
      handleSignedIn,
      retrySetup,
      dismissSetupNotice,
      signOut,
      cashOut,
      showToast,
      clearToast,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside AppProvider');
  }
  return ctx;
}
