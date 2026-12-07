import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  ThrottlerException,
  ThrottlerStorageService,
} from '@nestjs/throttler';
import { LoginThrottlerGuard } from './login-throttler.guard.js';

function createContext(ip: string, email: string): ExecutionContext {
  const headers: Record<string, string | number> = {};
  const req = { ip, headers: {}, body: { email } };
  const res = {
    header: (name: string, value: string | number) => {
      headers[name] = value;
    },
  };
  class DummyController {
    login() {
      return undefined;
    }
  }
  return {
    getClass: () => DummyController,
    getHandler: () => DummyController.prototype.login,
    switchToHttp: () => ({
      getRequest: () => req,
      getResponse: () => res,
    }),
  } as unknown as ExecutionContext;
}

describe('LoginThrottlerGuard', () => {
  it('blocks the 6th request from the same IP across different emails', async () => {
    const storage = new ThrottlerStorageService();
    const guard = new LoginThrottlerGuard(
      [{ ttl: 60_000, limit: 5 }],
      storage,
      new Reflector(),
    );
    await guard.onModuleInit();

    for (let i = 1; i <= 5; i += 1) {
      await expect(
        guard.canActivate(createContext('203.0.113.10', `user${i}@example.com`)),
      ).resolves.toBe(true);
    }

    await expect(
      guard.canActivate(createContext('203.0.113.10', 'user6@example.com')),
    ).rejects.toThrow(ThrottlerException);
    storage.onApplicationShutdown();
  });

  it('blocks the 6th request targeting the same email across rotating IPs', async () => {
    const storage = new ThrottlerStorageService();
    const guard = new LoginThrottlerGuard(
      [{ ttl: 60_000, limit: 5 }],
      storage,
      new Reflector(),
    );
    await guard.onModuleInit();

    for (let i = 1; i <= 5; i += 1) {
      await expect(
        guard.canActivate(
          createContext(`198.51.100.${i}`, i % 2 === 0 ? ' Admin@DRLAND.vn ' : 'admin@drland.vn'),
        ),
      ).resolves.toBe(true);
    }

    await expect(
      guard.canActivate(createContext('198.51.100.99', 'ADMIN@drland.vn')),
    ).rejects.toThrow(ThrottlerException);
    storage.onApplicationShutdown();
  });
});
