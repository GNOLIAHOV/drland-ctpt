import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import {
  BillingService,
  type BillingResponse,
  type PaginatedBillings,
} from './billing.service.js';
import { CreateBillingDto } from './dto/create-billing.dto.js';
import { QueryBillingDto } from './dto/query-billing.dto.js';

const VIETQR_ALLOWED_HOST = 'img.vietqr.io';
const VIETQR_MAX_REDIRECTS = 2;
const VIETQR_MAX_BYTES = 1024 * 1024; // 1 MB hard cap
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/svg+xml',
]);

function assertSafeVietQrUrl(rawUrl: unknown, baseUrl?: string): URL {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    throw new BadRequestException('Chỉ hỗ trợ tải ảnh từ img.vietqr.io');
  }
  let parsed: URL;
  try {
    parsed = baseUrl ? new URL(rawUrl, baseUrl) : new URL(rawUrl);
  } catch {
    throw new BadRequestException('Chỉ hỗ trợ tải ảnh từ img.vietqr.io');
  }
  if (
    parsed.protocol !== 'https:' ||
    parsed.hostname !== VIETQR_ALLOWED_HOST ||
    parsed.port !== '' ||
    parsed.username !== '' ||
    parsed.password !== ''
  ) {
    throw new BadRequestException('Chỉ hỗ trợ tải ảnh từ img.vietqr.io');
  }
  return parsed;
}

async function readBoundedBuffer(
  response: globalThis.Response,
  maxBytes: number,
): Promise<Buffer> {
  const declaredLen = Number(response.headers.get('content-length'));
  if (Number.isFinite(declaredLen) && declaredLen > maxBytes) {
    await response.body?.cancel();
    throw new BadRequestException('Ảnh mã QR vượt quá dung lượng cho phép');
  }

  if (!response.body) {
    const ab = await response.arrayBuffer();
    if (ab.byteLength > maxBytes) {
      throw new BadRequestException('Ảnh mã QR vượt quá dung lượng cho phép');
    }
    return Buffer.from(ab);
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      if (value) {
        totalBytes += value.byteLength;
        if (totalBytes > maxBytes) {
          await reader.cancel();
          throw new BadRequestException('Ảnh mã QR vượt quá dung lượng cho phép');
        }
        chunks.push(value);
      }
    }
  } finally {
    reader.releaseLock();
  }

  return Buffer.concat(chunks, totalBytes);
}

/** Billing data is financial — every route is Admin-only. */
@Controller('billings')
@UseGuards(JwtAuthGuard)
export class BillingController {
  constructor(private readonly billing: BillingService) {}

  @Post()
  create(@Body() dto: CreateBillingDto): Promise<BillingResponse> {
    return this.billing.create(dto);
  }

  @Get()
  findAll(@Query() query: QueryBillingDto): Promise<PaginatedBillings> {
    return this.billing.findAll(query);
  }

  @Get('qr-proxy')
  async proxyQr(@Query('url') qrUrl: string, @Res() res: Response): Promise<void> {
    let currentUrl = assertSafeVietQrUrl(qrUrl);
    const signal = AbortSignal.timeout(8_000);

    try {
      let response: globalThis.Response | null = null;
      for (let hop = 0; hop <= VIETQR_MAX_REDIRECTS; hop += 1) {
        response = await fetch(currentUrl.toString(), {
          redirect: 'manual',
          signal,
        });

        if (REDIRECT_STATUSES.has(response.status)) {
          const location = response.headers.get('location');
          await response.body?.cancel();
          if (!location || hop === VIETQR_MAX_REDIRECTS) {
            throw new BadRequestException('Không thể lấy ảnh từ VietQR');
          }
          // Re-validate every redirect hop against img.vietqr.io to prevent SSRF via redirect
          currentUrl = assertSafeVietQrUrl(location, currentUrl.toString());
          continue;
        }
        break;
      }

      if (!response || !response.ok) {
        await response?.body?.cancel();
        throw new BadRequestException('Không thể lấy ảnh từ VietQR');
      }
      const rawContentType = response.headers.get('content-type') || '';
      const mediaType = rawContentType.split(';')[0].trim().toLowerCase();
      if (!ALLOWED_IMAGE_MIME_TYPES.has(mediaType)) {
        await response.body?.cancel();
        throw new BadRequestException('Phản hồi từ VietQR không phải hình ảnh hợp lệ');
      }

      const imageBuffer = await readBoundedBuffer(response, VIETQR_MAX_BYTES);
      res.setHeader(
        'Content-Type',
        mediaType === 'image/svg+xml' ? 'image/svg+xml; charset=utf-8' : mediaType,
      );
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader(
        'Content-Security-Policy',
        "sandbox; default-src 'none'; img-src data:; style-src 'unsafe-inline'",
      );
      res.setHeader('Cache-Control', 'private, max-age=86400');
      res.send(imageBuffer);
    } catch (err) {
      if (err instanceof BadRequestException) {
        throw err;
      }
      throw new BadRequestException('Lỗi kết nối đến dịch vụ VietQR');
    }
  }

  @Get(':id')
  findOne(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ): Promise<BillingResponse> {
    return this.billing.findOne(id);
  }

  @Patch(':id/pay')
  markAsPaid(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ): Promise<BillingResponse> {
    return this.billing.markAsPaid(id);
  }

  @Delete(':id')
  remove(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ): Promise<{ success: boolean; message: string }> {
    return this.billing.remove(id);
  }
}
