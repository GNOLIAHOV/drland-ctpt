import { Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

/**
 * Attaches the authenticated admin to `req.user` when a valid Bearer JWT is
 * supplied, without rejecting unauthenticated public requests.
 */
@Injectable()
export class OptionalJwtAuthGuard extends AuthGuard('jwt') {
  override handleRequest<TUser = unknown>(err: unknown, user: TUser): TUser {
    if (err || !user) {
      return null as TUser;
    }
    return user;
  }
}
