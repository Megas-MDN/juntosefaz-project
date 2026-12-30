export interface CreateChargeInput { reference: string; amountCents: number }
export interface Charge { providerId: string; pixCode: string }
export type Outcome = 'approve' | 'decline';

export interface PaymentProvider {
  /** Cria uma cobrança Pix pendente. A resposta já vem validada. */
  createCharge(input: CreateChargeInput): Promise<Charge>;
  /** Simula o desfecho no ambiente de testes; resolve só se o provedor confirmar. */
  simulate(providerId: string, outcome: Outcome): Promise<void>;
}

/**
 * `rejected`: o provedor recusou claramente, nada foi criado.
 * `uncertain`: não sabemos se a operação aconteceu.
 */
export class ProviderError extends Error {
  constructor(
    readonly kind: 'rejected' | 'uncertain',
    readonly code: string,
  ) {
    super(`Provedor de pagamento: ${code}`);
  }
}
