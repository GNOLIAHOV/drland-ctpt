import {
  BadRequestException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AuthenticatedAdmin, JwtPayload } from './auth.types.js';
import type { ChangePasswordDto } from './dto/change-password.dto.js';
import type { LoginDto } from './dto/login.dto.js';

// Hash compared against when the email does not exist, so response time does
// not reveal whether an account exists (mitigates user enumeration).
const DUMMY_HASH = bcrypt.hashSync('dummy-password-for-timing', 10);
const BCRYPT_ROUNDS = 12;

export interface LoginResult {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: string;
  admin: AuthenticatedAdmin;
}

export interface ChangePasswordResult {
  message: string;
  admin: AuthenticatedAdmin;
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: string;
}

@Injectable()
export class AuthService {
  private readonly auditLogger = new Logger('SecurityAudit');

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async login(dto: LoginDto, expiresIn: string): Promise<LoginResult> {
    const normalizedEmail = dto.email.trim().toLowerCase();
    const admin = await this.prisma.admin.findUnique({
      where: { email: normalizedEmail },
    });

    const passwordOk = await bcrypt.compare(
      dto.password,
      admin?.passwordHash ?? DUMMY_HASH,
    );

    if (!admin || !passwordOk) {
      this.auditLogger.warn(`Failed login attempt for email=${normalizedEmail}`);
      throw new UnauthorizedException('Email hoặc mật khẩu không đúng');
    }

    const updatedAtMs =
      admin.updatedAt instanceof Date ? admin.updatedAt.getTime() : 0;
    const iatMs = Math.max(Date.now(), updatedAtMs);
    const payload: JwtPayload = { sub: admin.id, email: admin.email, iatMs };
    const accessToken = await this.jwt.signAsync(payload);

    this.auditLogger.log(`Admin login succeeded for email=${admin.email}`);

    return {
      accessToken,
      tokenType: 'Bearer',
      expiresIn,
      admin: { id: admin.id, email: admin.email, fullName: admin.fullName },
    };
  }

  async changePassword(
    adminId: string,
    dto: ChangePasswordDto,
    expiresIn = '1d',
  ): Promise<ChangePasswordResult> {
    const admin = await this.prisma.admin.findUnique({
      where: { id: adminId },
    });

    if (!admin) {
      throw new UnauthorizedException('Tài khoản quản trị không tồn tại');
    }

    const currentPasswordOk = await bcrypt.compare(
      dto.currentPassword,
      admin.passwordHash,
    );
    if (!currentPasswordOk) {
      this.auditLogger.warn(
        `Failed password change (wrong current password) for email=${admin.email}`,
      );
      throw new BadRequestException('Mật khẩu hiện tại không đúng');
    }

    if (dto.currentPassword === dto.newPassword) {
      throw new BadRequestException('Mật khẩu mới phải khác mật khẩu hiện tại');
    }

    const passwordHash = await bcrypt.hash(dto.newPassword, BCRYPT_ROUNDS);
    const trimmedName = dto.fullName?.trim();
    const prevUpdatedMs =
      admin.updatedAt instanceof Date ? admin.updatedAt.getTime() : 0;
    const revokedAt = new Date(Math.max(Date.now(), prevUpdatedMs + 1));

    const updated = await this.prisma.admin.update({
      where: { id: adminId },
      data: {
        passwordHash,
        updatedAt: revokedAt,
        ...(trimmedName ? { fullName: trimmedName } : {}),
      },
      select: { id: true, email: true, fullName: true, updatedAt: true },
    });

    const newIatMs =
      updated.updatedAt instanceof Date
        ? updated.updatedAt.getTime()
        : revokedAt.getTime();
    const accessToken = await this.jwt.signAsync({
      sub: updated.id,
      email: updated.email,
      iatMs: newIatMs,
    } satisfies JwtPayload);

    this.auditLogger.log(
      `Admin password rotated and prior sessions revoked for email=${updated.email}`,
    );

    return {
      message: 'Đã đổi mật khẩu thành công',
      admin: {
        id: updated.id,
        email: updated.email,
        fullName: updated.fullName,
      },
      accessToken,
      tokenType: 'Bearer',
      expiresIn,
    };
  }

  /** Revokes all currently issued JWT tokens for this admin server-side. */
  async logout(adminId: string): Promise<{ message: string }> {
    const admin = await this.prisma.admin.findUnique({
      where: { id: adminId },
      select: { id: true, email: true, updatedAt: true },
    });

    if (admin) {
      const prevUpdatedMs =
        admin.updatedAt instanceof Date ? admin.updatedAt.getTime() : 0;
      const revokedAt = new Date(Math.max(Date.now(), prevUpdatedMs + 1));
      await this.prisma.admin.update({
        where: { id: adminId },
        data: { updatedAt: revokedAt },
      });
      this.auditLogger.log(
        `Admin logged out and revoked all sessions for email=${admin.email}`,
      );
    }

    return { message: 'Đã đăng xuất và thu hồi phiên đăng nhập' };
  }
}
