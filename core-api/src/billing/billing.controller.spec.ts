import { BadRequestException } from '@nestjs/common';
import type { Response } from 'express';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BillingController } from './billing.controller.js';
import type { BillingService } from './billing.service.js';

function createMockResponse() {
  const headers: Record<string, string> = {};
  let body: Buffer | undefined;
  const res = {
    setHeader: vi.fn((name: string, value: string) => {
      headers[name.toLowerCase()] = value;
    }),
    send: vi.fn((payload: Buffer) => {
      body = payload;
    }),
  } as unknown as Response;
  return { res, headers, getBody: () => body };
}

describe('BillingController.proxyQr', () => {
  const controller = new BillingController({} as BillingService);

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('follows a legitimate same-host 301 redirect (.png -> .svg) with manual redirect and private cache', async () => {
    const svgBytes = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
    const firstUrl =
      'https://img.vietqr.io/image/zalopay-0943257089-compact2.png?amount=3840000';
    const redirectedUrl =
      'https://img.vietqr.io/image/zalopay-0943257089-compact2.svg?amount=3840000';

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(null, {
          status: 301,
          headers: { location: redirectedUrl },
        }),
      )
      .mockResolvedValueOnce(
        new Response(svgBytes, {
          status: 200,
          headers: { 'content-type': 'image/svg+xml; charset=utf-8' },
        }),
      );

    const { res, headers, getBody } = createMockResponse();
    await controller.proxyQr(firstUrl, res);

    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(fetchSpy).toHaveBeenNthCalledWith(
      1,
      firstUrl,
      expect.objectContaining({ redirect: 'manual' }),
    );
    expect(fetchSpy).toHaveBeenNthCalledWith(
      2,
      redirectedUrl,
      expect.objectContaining({ redirect: 'manual' }),
    );
    expect(headers['content-type']).toBe('image/svg+xml; charset=utf-8');
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['cache-control']).toBe('private, max-age=86400');
    expect(headers['content-security-policy']).toContain('sandbox');
    expect(headers['content-security-policy']).toContain("default-src 'none'");
    expect(getBody()?.equals(svgBytes)).toBe(true);
  });

  it('supports relative same-host redirects on img.vietqr.io', async () => {
    const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(null, {
          status: 301,
          headers: { location: '/image/zalopay-compact2.png' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(pngBytes, {
          status: 200,
          headers: { 'content-type': 'image/png' },
        }),
      );

    const { res, headers } = createMockResponse();
    await controller.proxyQr('https://img.vietqr.io/image/old.png', res);

    expect(fetchSpy).toHaveBeenNthCalledWith(
      2,
      'https://img.vietqr.io/image/zalopay-compact2.png',
      expect.objectContaining({ redirect: 'manual' }),
    );
    expect(headers['content-type']).toBe('image/png');
  });

  it('blocks cross-host, protocol-downgrade, and protocol-relative SSRF redirects', async () => {
    const { res } = createMockResponse();

    for (const badLocation of [
      'http://169.254.169.254/latest/meta-data/',
      'http://img.vietqr.io/image/downgrade.png',
      '//evil.example/qr.png',
      'https://evil.example/qr.png',
    ]) {
      vi.restoreAllMocks();
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        new Response(null, {
          status: 302,
          headers: { location: badLocation },
        }),
      );

      await expect(
        controller.proxyQr('https://img.vietqr.io/image/test.png', res),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(fetchSpy).toHaveBeenCalledTimes(1);
    }
  });

  it('rejects missing Location header and redirect loops exceeding max hops', async () => {
    const { res } = createMockResponse();

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(null, { status: 302 }),
    );
    await expect(
      controller.proxyQr('https://img.vietqr.io/image/no-loc.png', res),
    ).rejects.toBeInstanceOf(BadRequestException);

    vi.restoreAllMocks();
    const loopSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(() =>
      Promise.resolve(
        new Response(null, {
          status: 301,
          headers: { location: 'https://img.vietqr.io/image/loop.png' },
        }),
      ),
    );
    await expect(
      controller.proxyQr('https://img.vietqr.io/image/loop.png', res),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(loopSpy).toHaveBeenCalledTimes(3);
  });

  it('blocks non-VietQR hosts, custom ports, credentials, missing url, invalid MIME, and oversize responses', async () => {
    const { res } = createMockResponse();

    for (const invalidUrl of [
      '',
      'https://evil.example/qr.png',
      'https://img.vietqr.io:8443/image/test.png',
      'https://user:pass@img.vietqr.io/image/test.png',
      ['https://img.vietqr.io/image/a.png'] as unknown as string,
    ]) {
      await expect(controller.proxyQr(invalidUrl, res)).rejects.toBeInstanceOf(
        BadRequestException,
      );
    }

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response('<html>not an image</html>', {
        status: 200,
        headers: { 'content-type': 'text/html' },
      }),
    );
    await expect(
      controller.proxyQr('https://img.vietqr.io/image/test.png', res),
    ).rejects.toBeInstanceOf(BadRequestException);

    vi.restoreAllMocks();
    const oversized = Buffer.alloc(1024 * 1024 + 16, 0x41);
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(oversized, {
        status: 200,
        headers: { 'content-type': 'image/png' },
      }),
    );
    await expect(
      controller.proxyQr('https://img.vietqr.io/image/huge.png', res),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
