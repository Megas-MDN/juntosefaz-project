import cookieParser from 'cookie-parser';
import { sql } from 'drizzle-orm';
import express, { Router } from 'express';
import helmet from 'helmet';
import type { Logger } from 'pino';
import swaggerUi from 'swagger-ui-express';
import type { Config } from './config.js';
import type { Db } from './db/client.js';
import { errorHandler, notFoundHandler, safeError } from './lib/errors.js';
import { requestLogger } from './lib/logger.js';
import { authenticate, checkOrigin, requireRole } from './modules/auth/middleware.js';
import { authRoutes } from './modules/auth/routes.js';
import { createAuthService } from './modules/auth/service.js';
import { adminBookRoutes, bookRoutes } from './modules/books/routes.js';
import { createBookService } from './modules/books/service.js';
import { adminOrderRoutes, orderRoutes } from './modules/orders/routes.js';
import { createOrderService } from './modules/orders/service.js';
import type { PaymentProvider } from './modules/payments/provider.js';
import { adminPaymentRoutes } from './modules/payments/routes.js';
import { createPaymentService } from './modules/payments/service.js';
import { webhookRoutes } from './modules/webhooks/routes.js';
import { openapi } from './openapi.js';

interface Deps {
  config: Pick<Config, 'NODE_ENV' | 'APP_ORIGIN' | 'JWT_SECRET' | 'WEBHOOK_SECRET' | 'DEMO_MODE'>;
  db: Db;
  logger: Logger;
  provider: PaymentProvider;
}

export function createApp({ config, db, logger, provider }: Deps) {
  const auth = createAuthService(db, config.JWT_SECRET, config.DEMO_MODE);
  const books = createBookService(db);
  const payments = createPaymentService(db, provider);
  const orders = createOrderService(db, books);

  const app = express();
  app.disable('x-powered-by');
  // O Caddy é o único proxy na frente da API.
  app.set('trust proxy', 1);
  app.use(requestLogger(logger), helmet());

  const api = Router();
  api.get('/health', async (req, res) => {
    try {
      await db.execute(sql`SELECT 1`);
      res.json({ status: 'ok' });
    } catch (error) {
      req.log.error({ error: safeError(error) }, 'banco indisponível');
      res.status(503).json({ status: 'unavailable' });
    }
  });
  // Antes do JSON e da sessão: autentica pela assinatura do corpo bruto.
  api.use('/webhooks', webhookRoutes(payments, config.WEBHOOK_SECRET));

  api.use(express.json({ limit: '32kb' }), cookieParser(), checkOrigin(config.APP_ORIGIN), authenticate(auth));
  api.use('/auth', authRoutes(auth, config.NODE_ENV === 'production', config.DEMO_MODE));
  api.use('/books', bookRoutes(books));
  api.use('/orders', requireRole(), orderRoutes(orders, payments));
  api.use('/admin', requireRole('admin'));
  api.use('/admin/books', adminBookRoutes(books));
  api.use('/admin/orders', adminOrderRoutes(orders));
  api.use('/admin/payments', adminPaymentRoutes(payments));

  app.get('/api/openapi.json', (_req, res) => {
    res.json(openapi);
  });
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openapi));
  app.use('/api/v1', api);
  app.use(notFoundHandler, errorHandler);
  return app;
}
