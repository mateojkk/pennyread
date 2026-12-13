import type { SectionContent } from '../types/models';
import { api } from './api';
import { AppError, isAppError } from './errors';
import { fiber } from './fiber';

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export interface UnlockResult {
  section: SectionContent;
  alreadyUnlocked: boolean;
}

/**
 * Orchestrates the one-tap unlock flow strictly through the api and fiber modules:
 * 1. Request a payment request from api
 * 2. Pay automatically via fiber (no confirmation popup)
 * 3. Poll api.confirmPayment every 1s for up to 20s
 * 4. If expired, retry once silently before returning an error
 * 5. If already unlocked, fetch and display the section directly
 */
export async function unlockSection(
  sectionId: string,
  email: string,
  attempt = 0,
): Promise<UnlockResult> {
  let paymentReq;
  try {
    paymentReq = await api.createSectionPaymentRequest(sectionId);
  } catch (err) {
    if (isAppError(err) && err.code === 'ALREADY_UNLOCKED') {
      const section = await api.getSection(sectionId);
      return { section, alreadyUnlocked: true };
    }
    throw err;
  }

  await fiber.pay(paymentReq.invoice, paymentReq.amountShannons, email);

  for (let poll = 0; poll < 20; poll += 1) {
    const confirmation = await api.confirmPayment(paymentReq.invoiceId);
    if (confirmation.status === 'paid' && confirmation.unlocked && confirmation.section) {
      return { section: confirmation.section, alreadyUnlocked: false };
    }
    if (confirmation.status === 'expired') {
      if (attempt === 0) {
        return unlockSection(sectionId, email, 1);
      }
      throw new AppError('INVOICE_EXPIRED', 408);
    }
    if (poll < 19) {
      await wait(1000);
    }
  }

  if (attempt === 0) {
    return unlockSection(sectionId, email, 1);
  }
  throw new AppError('INVOICE_EXPIRED', 408);
}
