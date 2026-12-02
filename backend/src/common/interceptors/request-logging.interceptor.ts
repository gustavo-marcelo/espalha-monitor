import { CallHandler, ExecutionContext, Injectable, Logger, NestInterceptor } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Request, Response } from 'express';
import { Observable, tap } from 'rxjs';

type RequestWithError = Request & { user?: { id?: string } };

@Injectable()
export class RequestLoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const request = http.getRequest<RequestWithError>();
    const response = http.getResponse<Response>();
    const header = request.headers['x-request-id'];
    const incoming = Array.isArray(header) ? header[0] : header;
    const requestId = incoming && incoming.length <= 100 ? incoming : randomUUID();

    response.setHeader('x-request-id', requestId);

    const startedAt = Date.now();
    const log = (error?: unknown): void => {
      const duration = Date.now() - startedAt;
      const status =
        error && typeof error === 'object' && 'status' in error
          ? Number((error as { status?: number }).status ?? response.statusCode)
          : response.statusCode;
      const line = `${request.method} ${request.originalUrl} ${status} ${duration}ms requestId=${requestId}`;

      if (status >= 500) {
        this.logger.error(line);
      } else if (status >= 400) {
        this.logger.warn(line);
      } else {
        this.logger.log(line);
      }
    };

    return next.handle().pipe(
      tap({
        next: () => log(),
        error: (error: unknown) => log(error),
      }),
    );
  }
}
