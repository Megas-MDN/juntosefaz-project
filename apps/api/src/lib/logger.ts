import { randomUUID } from 'node:crypto';
import type { User } from '@livraria/shared';
import type { RequestHandler } from 'express';
import { pino, type DestinationStream, type Logger } from 'pino';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      log: Logger;
      correlationId: string;
      user?: User;
    }
  }
}

export function createLogger(level: string, destination?: DestinationStream) {
  const options = {
    level,
    redact: {
      paths: ['password', 'token', 'pixCode', 'pix_code', 'authorization', 'cookie', '*.password', '*.token', '*.pixCode'],
      censor: '[omitido]',
    },
  };
  return destination ? pino(options, destination) : pino(options);
}

/** Registra só método, caminho, status e duração: corpo, query e cabeçalhos ficam fora. */
export function requestLogger(logger: Logger): RequestHandler {
  return (req, res, next) => {
    const received = req.get('x-correlation-id');
    req.correlationId = received && /^[\w-]{8,64}$/.test(received) ? received : randomUUID();
    req.log = logger.child({ correlationId: req.correlationId });
    res.setHeader('X-Correlation-Id', req.correlationId);
    const start = performance.now();
    const path = req.path;
    res.on('finish', () => {
      req.log.info(
        { method: req.method, path, status: res.statusCode, ms: Math.round(performance.now() - start) },
        'requisição concluída',
      );
    });
    next();
  };
}
