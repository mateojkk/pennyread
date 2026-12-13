import { config } from '../config.js';
import { FiberPayments } from './fiber.js';
import { MockPayments } from './mock.js';
import type { PaymentsProvider } from './types.js';

export function createPayments(): PaymentsProvider {
  return config.paymentsProvider === 'fiber' ? new FiberPayments() : new MockPayments(config.mockAutoPayMs);
}
export { MockPayments, FiberPayments };
export type { PaymentsProvider } from './types.js';
