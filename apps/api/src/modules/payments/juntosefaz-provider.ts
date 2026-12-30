import { z } from 'zod';
import { ProviderError, type PaymentProvider } from './provider.js';

const base = z.object({ id: z.string().min(1), environment: z.literal('staging') });
const createdSchema = base.extend({
  status: z.literal('pending'),
  amount: z.number(),
  reference: z.string(),
  pix_code: z.string().min(1),
});
const actionSchema = base.extend({ status: z.enum(['approved', 'declined']) });

interface Options { baseUrl: string; token: string; timeoutMs: number; fetch?: typeof fetch }

export function createJuntosSeFazProvider({ baseUrl, token, timeoutMs, fetch: doFetch = fetch }: Options): PaymentProvider {
  async function post(path: string, body: unknown): Promise<unknown> {
    let response: Response;
    let text: string;
    try {
      response = await doFetch(`${baseUrl}${path}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        redirect: 'error',
        signal: AbortSignal.timeout(timeoutMs),
      });
      text = await response.text();
    } catch (error) {
      const timedOut = error instanceof Error && error.name === 'TimeoutError';
      throw new ProviderError('uncertain', timedOut ? 'timeout' : 'network_error');
    }
    if (!response.ok) {
      const rejected = response.status >= 400 && response.status < 500 && response.status !== 408;
      throw new ProviderError(rejected ? 'rejected' : 'uncertain', `http_${response.status}`);
    }
    try {
      return JSON.parse(text);
    } catch {
      throw new ProviderError('uncertain', 'invalid_response');
    }
  }

  return {
    async createCharge({ reference, amountCents }) {
      // O gateway usa reais com decimais; internamente só existem centavos.
      const raw = await post('/payments', { amount: amountCents / 100, currency: 'BRL', reference, method: 'pix' });
      const parsed = createdSchema.safeParse(raw);
      if (!parsed.success) throw new ProviderError('uncertain', 'invalid_response');
      const { id, amount, reference: echoed, pix_code } = parsed.data;
      if (echoed !== reference || Math.round(amount * 100) !== amountCents) {
        throw new ProviderError('uncertain', 'response_mismatch');
      }
      return { providerId: id, pixCode: pix_code };
    },

    async simulate(providerId, outcome) {
      const raw = await post(`/payments/${encodeURIComponent(providerId)}/${outcome}`, { reason: 'simulacao' });
      const parsed = actionSchema.safeParse(raw);
      if (!parsed.success) throw new ProviderError('uncertain', 'invalid_response');
      const expected = outcome === 'approve' ? 'approved' : 'declined';
      if (parsed.data.id !== providerId || parsed.data.status !== expected) {
        throw new ProviderError('uncertain', 'response_mismatch');
      }
    },
  };
}
