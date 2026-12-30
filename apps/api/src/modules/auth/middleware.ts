import type { Role, User } from '@livraria/shared';
import type { Request, RequestHandler } from 'express';
import { AppError } from '../../lib/errors.js';
import type { AuthService } from './service.js';

export const SESSION_COOKIE = 'session';

export function authenticate(auth: AuthService): RequestHandler {
  return async (req, _res, next) => {
    const token: unknown = req.cookies?.[SESSION_COOKIE];
    if (typeof token === 'string') req.user = (await auth.userFromToken(token)) ?? undefined;
    next();
  };
}

/** Proteção CSRF: escritas vindas do navegador precisam ter a origem da aplicação. */
export function checkOrigin(appOrigin: string): RequestHandler {
  return (req, _res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    const origin = req.get('origin');
    const hasSession = Boolean(req.cookies?.[SESSION_COOKIE]);
    if (origin ? origin !== appOrigin : hasSession) {
      throw new AppError(403, 'invalid_origin', 'Origem não permitida');
    }
    next();
  };
}

export function currentUser(req: Request): User {
  if (!req.user) throw new AppError(401, 'unauthenticated', 'Entre na sua conta para continuar');
  return req.user;
}

export function requireRole(role?: Role): RequestHandler {
  return (req, _res, next) => {
    const user = currentUser(req);
    if (role && user.role !== role) throw new AppError(403, 'forbidden', 'Acesso não permitido');
    next();
  };
}
