import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { createDb } from './db/client.js';
import { safeError } from './lib/errors.js';
import { createLogger } from './lib/logger.js';
import { createFakeProvider } from './modules/payments/fake-provider.js';
import { createJuntosSeFazProvider } from './modules/payments/juntosefaz-provider.js';

const config = loadConfig(process.env);
const logger = createLogger(config.LOG_LEVEL);
const { db, pool } = createDb(config.DATABASE_URL);
pool.on('error', (error) => logger.error({ error: safeError(error) }, 'conexão ociosa com o banco falhou'));

const provider =
  config.PAYMENT_PROVIDER === 'juntosefaz'
    ? createJuntosSeFazProvider({
        baseUrl: config.GATEWAY_BASE_URL, token: config.GATEWAY_TOKEN, timeoutMs: config.GATEWAY_TIMEOUT_MS,
      })
    : createFakeProvider();

const server = createApp({ config, db, logger, provider }).listen(config.PORT, () => {
  logger.info({ port: config.PORT, provider: config.PAYMENT_PROVIDER }, 'API iniciada');
});

for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.once(signal, () => {
    logger.info({ signal }, 'encerrando');
    server.close(() => void pool.end().then(() => process.exit(0)));
    setTimeout(() => process.exit(1), 10_000).unref();
  });
}
