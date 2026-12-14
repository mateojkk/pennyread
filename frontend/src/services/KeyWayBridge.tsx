import { useEffect } from 'react';
import { useCkbWallet, useFiber, useKeyWay } from '@ckb-keyway/react';
import { setKeyWayRuntime } from './keywayBridge';
import { auth } from './auth';
import { fiber } from './fiber';

/**
 * Mounted once inside KeyWayProvider to feed live SDK state into the thin auth and fiber modules.
 */
export function KeyWayBridge() {
  const kw = useKeyWay();
  const wallet = useCkbWallet();
  const kwFiber = useFiber();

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
    });

    // If KeyWay is authenticated, keep auth.ts and fiber.ts in sync automatically
    if (kw.authenticated && kw.user?.id) {
      auth.syncExternalSession({
        email: kw.user.id,
        accountAddress: wallet.address,
      });
      fiber.syncExternalBalance(kw.user.id, kwFiber.channels, wallet.balance);
    }
  }, [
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
  ]);

  return null;
}
