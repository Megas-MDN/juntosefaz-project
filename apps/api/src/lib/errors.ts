import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';

export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}
export const notFound = (what: string) => new AppError(404, 'not_found', `${what} não encontrado`);
export const conflict = (code: string, message: string) => new AppError(409, code, message);

export const notFoundHandler: RequestHandler = () => {
  throw new AppError(404, 'route_not_found', 'Rota não encontrada');
};

function translate(error: unknown): AppError {
  if (error instanceof AppError) return error;
  if (error instanceof ZodError) {
    const issue = error.issues[0];
    const path = issue?.path.join('.');
    return new AppError(400, 'invalid_input', `Dados inválidos${path ? ` em ${path}` : ''}: ${issue?.message ?? ''}`);
  }
  // Erros do body-parser trazem status 4xx.
  const status = (error as { status?: unknown } | null)?.status;
  if (typeof status === 'number' && status >= 400 && status < 500) {
    return new AppError(status, 'bad_request', 'Requisição inválida');
  }
  return new AppError(500, 'internal_error', 'Erro interno. Tente novamente.');
}

/** Erros do Drizzle carregam os parâmetros da consulta (e-mail, hash, Pix); registra só a causa. */
export function safeError(error: unknown) {
  if (!(error instanceof Error)) return { type: typeof error };
  const source = 'query' in error && error.cause instanceof Error ? error.cause : error;
  return { type: source.name, message: source.message, code: (source as { code?: string }).code, stack: source.stack };
}

export const errorHandler: ErrorRequestHandler = (error, req, res, next) => {
  if (res.headersSent) return next(error);
  const known = translate(error);
  if (known.status >= 500) req.log.error({ error: safeError(error) }, 'erro não tratado');
  else req.log.info({ code: known.code }, 'requisição recusada');
  res.status(known.status).json({
    error: { code: known.code, message: known.message, correlationId: req.correlationId },
  });
};
