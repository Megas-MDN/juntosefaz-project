import { credentialsSchema } from '@livraria/shared';
import { Router, type CookieOptions } from 'express';
import { rateLimit } from 'express-rate-limit';
import { DEMO_ACCOUNTS } from '../../demo.js';
import { AppError } from '../../lib/errors.js';
import { currentUser, SESSION_COOKIE } from './middleware.js';
import { SESSION_SECONDS, type AuthService } from './service.js';

export function authRoutes(auth: AuthService, secureCookie: boolean, demoMode: boolean) {
  const router = Router();
  const cookie: CookieOptions = { httpOnly: true, sameSite: 'lax', secure: secureCookie, path: '/' };
  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    skipSuccessfulRequests: true,
    handler: (_req, _res, next) =>
      next(new AppError(429, 'too_many_attempts', 'Muitas tentativas. Aguarde alguns minutos.')),
  });

  router.post('/register', limiter, async (req, res) => {
    const { email, password } = credentialsSchema.parse(req.body);
    const user = await auth.register(email, password);
    res.cookie(SESSION_COOKIE, auth.issueToken(user), { ...cookie, maxAge: SESSION_SECONDS * 1000 });
    res.status(201).json(user);
  });
  router.post('/login', limiter, async (req, res) => {
    const { email, password } = credentialsSchema.parse(req.body);
    const user = await auth.login(email, password);
    res.cookie(SESSION_COOKIE, auth.issueToken(user), { ...cookie, maxAge: SESSION_SECONDS * 1000 });
    res.json(user);
  });
  router.post('/logout', (_req, res) => {
    res.clearCookie(SESSION_COOKIE, cookie).status(204).end();
  });
  router.get('/demo', (_req, res) => {
    res.json(demoMode ? DEMO_ACCOUNTS : []);
  });
  router.get('/me', (req, res) => {
    res.json(currentUser(req));
  });
  return router;
}
