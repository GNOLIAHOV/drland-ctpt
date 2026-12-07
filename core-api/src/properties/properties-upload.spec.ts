import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { hasValidImageMagicBytes } from './image-magic.js';
import { imageFileFilter } from './properties.controller.js';

describe('Properties Upload Filter', () => {
  it('accepts valid image MIME types (jpeg, png, webp)', () => {
    const validMimes = ['image/jpeg', 'image/png', 'image/webp'];

    for (const mime of validMimes) {
      let accepted = false;
      let caughtError: Error | null = null;

      imageFileFilter(
        {},
        { mimetype: mime } as Express.Multer.File,
        (err, accept) => {
          caughtError = err;
          accepted = accept;
        },
      );

      expect(caughtError).toBeNull();
      expect(accepted).toBe(true);
    }
  });

  it('rejects invalid MIME types (text, pdf, exe) with BadRequestException', () => {
    const invalidMimes = ['text/plain', 'application/pdf', 'application/octet-stream'];

    for (const mime of invalidMimes) {
      let accepted = true;
      let caughtError: Error | null = null;

      imageFileFilter(
        {},
        { mimetype: mime } as Express.Multer.File,
        (err, accept) => {
          caughtError = err;
          accepted = accept;
        },
      );

      expect(caughtError).toBeInstanceOf(BadRequestException);
      expect(accepted).toBe(false);
    }
  });

  it('validates real JPEG, PNG, and WEBP magic bytes and rejects disguised files', () => {
    const jpegBuf = Buffer.from([
      0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
    ]);
    const pngBuf = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    ]);
    const webpBuf = Buffer.from('RIFF\x24\x00\x00\x00WEBP', 'binary');
    const htmlPayload = Buffer.from('<html><script>alert(1)</script></html>');
    const svgPayload = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>');

    expect(hasValidImageMagicBytes(jpegBuf)).toBe(true);
    expect(hasValidImageMagicBytes(pngBuf)).toBe(true);
    expect(hasValidImageMagicBytes(webpBuf)).toBe(true);
    expect(hasValidImageMagicBytes(htmlPayload)).toBe(false);
    expect(hasValidImageMagicBytes(svgPayload)).toBe(false);
    expect(hasValidImageMagicBytes(Buffer.from('short'))).toBe(false);
  });
});
