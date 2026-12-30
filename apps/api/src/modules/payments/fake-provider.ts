import { randomUUID } from 'node:crypto';
import type { PaymentProvider } from './provider.js';

/** Simulação local, sem rede. Não representa o comportamento de um gateway real. */
export function createFakeProvider(): PaymentProvider {
  return {
    async createCharge() {
      const id = randomUUID();
      return { providerId: `fake_${id}`, pixCode: `PIX_FALSO_NAO_PAGAVEL_${id}` };
    },
    async simulate() {},
  };
}
