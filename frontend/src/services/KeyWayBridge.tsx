import { useEffect, useRef } from 'react';
import { useCkbWallet, useFiber, useKeyWay } from '@ckb-keyway/react';
import { useApp } from '../context/AppContext';
import { setKeyWayRuntime } from './keywayBridge';
import { auth } from './auth';
import { fiber } from './fiber';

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

  useEffect(() => {
    setKeyWayRuntime({
      ready: kw.ready,
      authenticated: kw.authenticated,
      userId: kw.user?.id,
      login: kw.login,
      logout: kw.logout,
      walletStatus: wallet.status,
      address: wallet.address,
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

  return null;
}
