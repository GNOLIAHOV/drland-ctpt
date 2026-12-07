import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import { extname, join } from 'node:path';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Logger,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { diskStorage } from 'multer';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { OptionalJwtAuthGuard } from '../auth/optional-jwt-auth.guard.js';
import { CreatePropertyDto } from './dto/create-property.dto.js';
import { QueryPropertyDto } from './dto/query-property.dto.js';
import { UpdatePropertyDto } from './dto/update-property.dto.js';
import { verifyImageFileMagicBytes } from './image-magic.js';
import {
  PropertiesService,
  type PaginatedProperties,
  type PropertyResponse,
  type PublicPropertyResponse,
} from './properties.service.js';

const ALLOWED_IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp']);

export const propertyImagesStorage = diskStorage({
  destination: (req, file, cb) => {
    const dest = join(process.cwd(), 'uploads', 'properties');
    cb(null, dest);
  },
  filename: (req, file, cb) => {
    const rawExt = extname(file.originalname).toLowerCase();
    const ext = ALLOWED_IMAGE_EXTS.has(rawExt) ? rawExt : '.jpg';
    const uniqueName = `${randomUUID()}${ext}`;
    cb(null, uniqueName);
  },
});

export const imageFileFilter = (
  req: unknown,
  file: Express.Multer.File,
  cb: (error: Error | null, acceptFile: boolean) => void,
) => {
  const allowedMimes = ['image/jpeg', 'image/png', 'image/webp'];
  if (!allowedMimes.includes(file.mimetype)) {
    return cb(
      new BadRequestException(
        'Định dạng file không hợp lệ. Chỉ chấp nhận ảnh JPG, PNG hoặc WEBP',
      ),
      false,
    );
  }
  cb(null, true);
};

/**
 * Boundaries (SPEC):
 *  - GET routes are public (tenants & AI Agent can read).
 *  - POST / PATCH / DELETE are Admin-only via JwtAuthGuard.
 *    The AI Agent must never be able to mutate rooms.
 */
@Controller('properties')
export class PropertiesController {
  private readonly auditLogger = new Logger('SecurityAudit');

  constructor(private readonly properties: PropertiesService) {}

  // ───── Public (tenant PII stripped unless authenticated Admin JWT) ─────

  @Get()
  @UseGuards(OptionalJwtAuthGuard)
  findAll(
    @Query() query: QueryPropertyDto,
    @Req() req: Request,
  ): Promise<PaginatedProperties> {
    return this.properties.findAll(query, {
      includeTenantPii: Boolean(req.user),
    });
  }

  @Get(':id')
  @UseGuards(OptionalJwtAuthGuard)
  findOne(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Req() req: Request,
  ): Promise<PropertyResponse | PublicPropertyResponse> {
    return this.properties.findOne(id, {
      includeTenantPii: Boolean(req.user),
    });
  }

  // ───── Admin only ─────

  @Post('upload-images')
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @UseInterceptors(
    FilesInterceptor('files', 10, {
      storage: propertyImagesStorage,
      fileFilter: imageFileFilter,
      limits: {
        fileSize: 5 * 1024 * 1024, // 5MB
      },
    }),
  )
  async uploadImages(
    @UploadedFiles() files: Express.Multer.File[],
    @Req() req: Request,
  ): Promise<{ urls: string[] }> {
    if (!files || files.length === 0) {
      throw new BadRequestException('Vui lòng chọn ít nhất một file ảnh');
    }

    const checks = await Promise.all(
      files.map((file) => verifyImageFileMagicBytes(file.path)),
    );
    if (checks.some((valid) => !valid)) {
      await Promise.all(
        files.map((file) => fs.unlink(file.path).catch(() => undefined)),
      );
      this.auditLogger.warn(
        `Rejected image upload failing magic-byte verification (count=${files.length})`,
      );
      throw new BadRequestException(
        'Nội dung file không phải hình ảnh hợp lệ (JPG, PNG hoặc WEBP)',
      );
    }

    const host = req.get('host') || 'localhost:3001';
    const protocol = req.protocol || 'http';
    const urls = files.map(
      (file) => `${protocol}://${host}/uploads/properties/${file.filename}`,
    );

    return { urls };
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  create(@Body() dto: CreatePropertyDto): Promise<PropertyResponse> {
    return this.properties.create(dto);
  }

  @Patch(':id')
  @Put(':id')
  @UseGuards(JwtAuthGuard)
  update(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: UpdatePropertyDto,
  ): Promise<PropertyResponse> {
    return this.properties.update(id, dto);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ): Promise<void> {
    return this.properties.remove(id);
  }
}
