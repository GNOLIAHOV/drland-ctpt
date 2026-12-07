import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import { AuthService } from './auth.service.js';
import { JwtStrategy } from './jwt.strategy.js';
import type { PrismaService } from '../prisma/prisma.service.js';

describe('AuthService', () => {
  const jwt = new JwtService({ secret: 'test-secret' });
  const passwordHash = bcrypt.hashSync('correct-password', 4);
  const admin = {
    id: '00000000-0000-0000-0000-000000000001',
    email: 'admin@test.local',
    passwordHash,
    fullName: 'Test Admin',
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const makeService = (found: typeof admin | null) => {
    const prisma = {
      admin: {
        findUnique: vi.fn().mockResolvedValue(found),
        update: vi.fn().mockImplementation(({ data }) =>
          Promise.resolve({
            id: found?.id ?? admin.id,
            email: found?.email ?? admin.email,
            fullName:
              (data.fullName as string | undefined) ??
              found?.fullName ??
              admin.fullName,
            updatedAt: (data.updatedAt as Date | undefined) ?? new Date(),
          }),
        ),
      },
    } as unknown as PrismaService;
    return { service: new AuthService(prisma, jwt), prisma };
  };

  it('returns a signed token for valid credentials', async () => {
    const { service, prisma } = makeService(admin);
    const result = await service.login(
      { email: '  ADMIN@test.local ', password: 'correct-password' },
      '1d',
    );

    expect(prisma.admin.findUnique).toHaveBeenCalledWith({
      where: { email: 'admin@test.local' },
    });
    expect(result.tokenType).toBe('Bearer');
    expect(result.admin).toEqual({
      id: admin.id,
      email: admin.email,
      fullName: admin.fullName,
    });
    const payload = await jwt.verifyAsync(result.accessToken);
    expect(payload).toMatchObject({ sub: admin.id, email: admin.email });
  });

  it('rejects a wrong password', async () => {
    const { service } = makeService(admin);
    await expect(
      service.login({ email: admin.email, password: 'wrong-password' }, '1d'),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects an unknown email', async () => {
    const { service } = makeService(null);
    await expect(
      service.login({ email: 'x@y.z', password: 'whatever-pass' }, '1d'),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  describe('changePassword', () => {
    it('hashes new password and updates fullName when current password is valid', async () => {
      const { service, prisma } = makeService(admin);
      const res = await service.changePassword(admin.id, {
        currentPassword: 'correct-password',
        newPassword: 'new-strong-password',
        fullName: 'Quản lý Mới',
      });

      expect(res.message).toBe('Đã đổi mật khẩu thành công');
      expect(res.admin).toEqual({
        id: admin.id,
        email: admin.email,
        fullName: 'Quản lý Mới',
      });
      const updateCall = (prisma.admin.update as ReturnType<typeof vi.fn>).mock.calls[0][0];
      expect(updateCall.where).toEqual({ id: admin.id });
      expect(await bcrypt.compare('new-strong-password', updateCall.data.passwordHash)).toBe(true);
    });

    it('rejects wrong current password', async () => {
      const { service, prisma } = makeService(admin);
      await expect(
        service.changePassword(admin.id, {
          currentPassword: 'wrong-password',
          newPassword: 'new-strong-password',
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.admin.update).not.toHaveBeenCalled();
    });

    it('rejects when newPassword equals currentPassword', async () => {
      const { service, prisma } = makeService(admin);
      await expect(
        service.changePassword(admin.id, {
          currentPassword: 'correct-password',
          newPassword: 'correct-password',
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.admin.update).not.toHaveBeenCalled();
    });

    it('rejects when admin account is missing', async () => {
      const { service } = makeService(null);
      await expect(
        service.changePassword(admin.id, {
          currentPassword: 'correct-password',
          newPassword: 'new-strong-password',
        }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it('rotates JWT accessToken with updated iatMs so prior tokens are revoked', async () => {
      const { service } = makeService(admin);
      const res = await service.changePassword(admin.id, {
        currentPassword: 'correct-password',
        newPassword: 'NewStrongPassword1',
      });
      expect(res.tokenType).toBe('Bearer');
      expect(typeof res.accessToken).toBe('string');
      const payload = await jwt.verifyAsync(res.accessToken);
      expect(typeof payload.iatMs).toBe('number');
      expect(payload.iatMs).toBeGreaterThan(admin.updatedAt.getTime());
    });
  });

  describe('logout & JwtStrategy revocation', () => {
    it('bumps updatedAt on logout to revoke existing sessions', async () => {
      const { service, prisma } = makeService(admin);
      const res = await service.logout(admin.id);
      expect(res.message).toContain('đăng xuất');
      expect(prisma.admin.update).toHaveBeenCalledTimes(1);
    });

    it('JwtStrategy rejects a token issued before admin.updatedAt and accepts a fresh token', async () => {
      const revokedAt = new Date('2026-12-07T12:00:00.000Z');
      const prisma = {
        admin: {
          findUnique: vi.fn().mockResolvedValue({
            id: admin.id,
            email: admin.email,
            fullName: admin.fullName,
            updatedAt: revokedAt,
          }),
        },
      } as unknown as PrismaService;
      const config = {
        getOrThrow: () => 'test-secret',
      } as unknown as ConfigService;

      const strategy = new JwtStrategy(config, prisma);

      // Token minted 1 second before password change / logout -> rejected
      await expect(
        strategy.validate({
          sub: admin.id,
          email: admin.email,
          iatMs: revokedAt.getTime() - 1000,
        }),
      ).rejects.toBeInstanceOf(UnauthorizedException);

      // Token minted at or after revokedAt -> accepted
      await expect(
        strategy.validate({
          sub: admin.id,
          email: admin.email,
          iatMs: revokedAt.getTime(),
        }),
      ).resolves.toEqual({
        id: admin.id,
        email: admin.email,
        fullName: admin.fullName,
      });
    });
  });
});
