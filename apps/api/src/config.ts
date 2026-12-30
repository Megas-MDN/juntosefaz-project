import { z } from 'zod';

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().default(3000),
    APP_ORIGIN: z.url(),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
    DATABASE_URL: z.string().min(1),
    JWT_SECRET: z.string().min(32),
    WEBHOOK_SECRET: z.string().min(32),
    PAYMENT_PROVIDER: z.enum(['fake', 'juntosefaz']).default('fake'),
    DEMO_MODE: z.enum(['true', 'false']).default('false').transform((v) => v === 'true'),
    GATEWAY_BASE_URL: z.url().default('https://www.juntosefaz.com.br/gateway/api/v1'),
    GATEWAY_TOKEN: z.string().default(''),
    GATEWAY_TIMEOUT_MS: z.coerce.number().int().min(100).max(30_000).default(8000),
  })
  .refine((c) => c.PAYMENT_PROVIDER === 'fake' || c.GATEWAY_TOKEN.length > 0, {
    path: ['GATEWAY_TOKEN'],
    message: 'obrigatório quando PAYMENT_PROVIDER=juntosefaz',
  });

export type Config = z.infer<typeof schema>;

export function loadConfig(env: NodeJS.ProcessEnv): Config {
  const result = schema.safeParse(env);
  if (result.success) return result.data;
  // Informa só o nome da variável e o motivo, nunca o valor.
  const issues = result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
  throw new Error(`Configuração inválida: ${issues}`);
}
