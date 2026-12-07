import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AuthenticatedAdmin, JwtPayload } from './auth.types.js';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    config: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.getOrThrow<string>('JWT_SECRET'),
      algorithms: ['HS256'],
    });
  }

  /**
   * Runs after signature/expiry are verified:
   * 1. Ensures the admin account still exists.
   * 2. Rejects any token minted before the latest password change or logout.
   */
  async validate(payload: JwtPayload): Promise<AuthenticatedAdmin> {
    const admin = await this.prisma.admin.findUnique({
      where: { id: payload.sub },
      select: { id: true, email: true, fullName: true, updatedAt: true },
    });
    if (!admin) {
      throw new UnauthorizedException();
    }

    const revokedBeforeMs =
      admin.updatedAt instanceof Date ? admin.updatedAt.getTime() : 0;
    if (typeof payload.iatMs === 'number') {
      if (payload.iatMs < revokedBeforeMs) {
        throw new UnauthorizedException('Phiên đăng nhập đã bị thu hồi');
      }
    } else if (typeof payload.iat === 'number') {
      if (payload.iat * 1000 + 1000 < revokedBeforeMs) {
        throw new UnauthorizedException('Phiên đăng nhập đã bị thu hồi');
      }
    }

    return {
      id: admin.id,
      email: admin.email,
      fullName: admin.fullName,
    };
  }
}
