import { Injectable, Logger } from '@nestjs/common';
import { ThrottlerGuard, type ThrottlerRequest } from '@nestjs/throttler';

/**
 * Global application rate-limit guard with dual-key brute-force protection on login:
 * 1. Enforces per-IP throttling across all routes (120 req/60s default, tighter per route via @Throttle).
 * 2. On login handlers, also enforces per-target-email throttling to block distributed / spoofed-IP attacks.
 */
@Injectable()
export class LoginThrottlerGuard extends ThrottlerGuard {
  private readonly auditLogger = new Logger('SecurityAudit');

  protected override async handleRequest(
    requestProps: ThrottlerRequest,
  ): Promise<boolean> {
    const { context, limit, ttl, blockDuration } = requestProps;
    const isLoginHandler = context.getHandler().name === 'login';

    try {
      await super.handleRequest(requestProps);
    } catch (err) {
      if (isLoginHandler) {
        const { req } = this.getRequestResponse(context);
        this.auditLogger.warn(`Login rate limit triggered for ip=${req.ip ?? 'unknown'}`);
      }
      throw err;
    }

    if (!isLoginHandler) {
      return true;
    }

    const { req, res } = this.getRequestResponse(context);
    const body = req.body as Record<string, unknown> | undefined;
    const rawEmail = typeof body?.email === 'string' ? body.email.trim() : '';

    if (rawEmail.length > 0) {
      const normalizedEmail = rawEmail.toLowerCase().slice(0, 254);
      const emailKey = this.generateKey(
        context,
        `email:${normalizedEmail}`,
        'login-email',
      );
      const { totalHits, timeToExpire, isBlocked, timeToBlockExpire } =
        await this.storageService.increment(
          emailKey,
          ttl,
          limit,
          blockDuration,
          'login-email',
        );

      if (isBlocked) {
        this.auditLogger.warn(
          `Login per-email rate limit triggered for email=${normalizedEmail}`,
        );
        this.setResponseHeader(res, 'Retry-After', timeToBlockExpire);
        await this.throwThrottlingException(context, {
          limit,
          ttl,
          key: emailKey,
          tracker: `email:${normalizedEmail}`,
          totalHits,
          timeToExpire,
          isBlocked,
          timeToBlockExpire,
        });
      }
    }

    return true;
  }
}
