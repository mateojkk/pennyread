import { useEffect, useRef } from 'react';
import { useCkbWallet, useFiber, useKeyWay } from '@ckb-keyway/react';
import { useApp } from '../context/AppContext';
import { setKeyWayRuntime } from './keywayBridge';
import { auth } from './auth';
import { fiber } from './fiber';
import { hydrateProfile } from '../utils/identity';

/**
 * Mounted once inside KeyWayProvider to feed live SDK state into the thin auth and fiber modules
 * and trigger Pennyread's post-sign-in setup as soon as KeyWay authenticates.
 */
export function KeyWayBridge() {
  const { handleSignedIn } = useApp();
  const kw = useKeyWay();
  const wallet = useCkbWallet();
  const kwFiber = useFiber();
  const prevAuthRef = useRef(false);
  const warmedUpRef = useRef(false);

  // Warm up the hosted node and refresh channels as soon as the reader is
  // signed in, so balance is current on refresh instead of only at payment.
  useEffect(() => {
    if (!kw.authenticated) {
      warmedUpRef.current = false;
      return;
    }
    if (warmedUpRef.current) return;
    warmedUpRef.current = true;
    void (async () => {
      try {
        if (kwFiber.status !== 'running') await kwFiber.start();
        await kwFiber.refreshChannels();
        await wallet.refreshBalance?.();
      } catch {
        warmedUpRef.current = false;
      }
    })();
  }, [kw.authenticated, kwFiber.status, kwFiber.start, kwFiber.refreshChannels, wallet.refreshBalance]);

  useEffect(() => {
    setKeyWayRuntime({
      ready: kw.ready,
      authenticated: kw.authenticated,
      userId: kw.user?.id,
      login: kw.login,
      logout: kw.logout,
      walletStatus: wallet.status,
      address: wallet.address,
      signer: wallet.signer,
      onChainBalance: wallet.balance,
      refreshBalance: wallet.refreshBalance,
      fiberStatus: kwFiber.status,
      fiberStartupStage: kwFiber.startupStage,
      startFiber: kwFiber.start,
      stopFiber: kwFiber.stop,
      node: kwFiber.node,
      channels: kwFiber.channels,
      refreshChannels: kwFiber.refreshChannels,
      estimatePayment: kwFiber.estimatePayment,
      payInvoice: kwFiber.payInvoice,
      createInvoice: kwFiber.createInvoice,
      closeChannel: kwFiber.closeChannel,
      openChannel: kwFiber.openChannel,
    });

    if (kw.authenticated && kw.user?.id) {
      const synced = auth.syncExternalSession({
        email: kw.user.id,
        accountAddress: wallet.address,
      });
      if (synced) {
        fiber.syncExternalBalance(synced.email, kwFiber.channels, wallet.balance);
        if (!prevAuthRef.current) {
          handleSignedIn(synced);
        void hydrateProfile(synced.email);
        }
      }
      prevAuthRef.current = true;
    } else if (!kw.authenticated) {
      prevAuthRef.current = false;
    }
  }, [
    handleSignedIn,
    kw.ready,
    kw.authenticated,
    kw.user?.id,
    kw.login,
    kw.logout,
    wallet.status,
    wallet.address,
    wallet.balance,
    wallet.refreshBalance,
    kwFiber.status,
    kwFiber.startupStage,
    kwFiber.start,
    kwFiber.stop,
    kwFiber.node,
    kwFiber.channels,
    kwFiber.refreshChannels,
    kwFiber.estimatePayment,
    kwFiber.payInvoice,
    kwFiber.createInvoice,
    kwFiber.closeChannel,
    kwFiber.openChannel,
  ]);

  // While signed in, turn CKB sent to the account address into credit by itself.
  useEffect(() => {
    if (!kw.authenticated) return;
    const email = auth.getSession()?.email;
    if (!email) return;
    return fiber.startCreditWatcher(email);
  }, [kw.authenticated, kw.user?.id]);

  return null;
}
