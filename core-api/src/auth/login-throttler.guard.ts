import { Injectable } from '@nestjs/common';
import { ThrottlerGuard, type ThrottlerRequest } from '@nestjs/throttler';

/**
 * Dual-key brute-force guard for POST /auth/login:
 * 1. Enforces per-IP limit via ThrottlerGuard (blocks credential stuffing across accounts).
 * 2. Enforces per-target-email limit (blocks distributed or spoofed-IP brute-force against an account).
 */
@Injectable()
export class LoginThrottlerGuard extends ThrottlerGuard {
  protected override async handleRequest(
    requestProps: ThrottlerRequest,
  ): Promise<boolean> {
    await super.handleRequest(requestProps);

    const { context, limit, ttl, blockDuration } = requestProps;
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
