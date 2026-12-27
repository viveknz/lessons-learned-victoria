/**
 * Logging and error replies. Each log line is JSON, and credentials are removed before it is written.
 */
import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

/** Removes anything that looks like a credential before it reaches the logs. */
export function redact(text: string): string {
  return text
    .replace(/postgres(ql)?:\/\/\S+/gi, '[connection string removed]')
    .replace(/(bearer\s+)\S+/gi, '$1[removed]')
    .replace(/\b(dapi|eyJ)[A-Za-z0-9._-]{10,}/g, '[token removed]')
    .replace(/((?:password|secret|token)["']?\s*[=:]\s*)\S+/gi, '$1[removed]');
}

export function logEvent(level: 'info' | 'warn' | 'error', message: string, detail: Record<string, unknown> = {}) {
  const line = redact(JSON.stringify({ time: new Date().toISOString(), level, message, ...detail }));
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
}

/** An error whose message is safe to show to the person using the app. */
export class UserError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
  }
}

type Handler = (req: Request, res: Response) => Promise<void>;

/** Wraps a route so every failure is logged with its route and request ID, and always gets a reply. */
export function route(handler: Handler) {
  return async (req: Request, res: Response, _next: NextFunction) => {
    const requestId = randomUUID().slice(0, 8);
    res.setHeader('x-request-id', requestId);
    try {
      await handler(req, res);
    } catch (err) {
      const status = err instanceof UserError ? err.status : 500;
      const error = err as Error & { code?: string };
      logEvent(status >= 500 ? 'error' : 'warn', error.message, {
        route: `${req.method} ${req.path}`,
        requestId,
        status,
        code: error.code,
      });
      if (!res.headersSent) {
        res.status(status).json({
          error: err instanceof UserError ? err.message : 'Something went wrong on the server. Try again in a moment.',
          requestId,
        });
      }
    }
  };
}
