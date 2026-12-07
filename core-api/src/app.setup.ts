import fs from 'node:fs';
import path from 'node:path';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { NextFunction, Request, Response } from 'express';

const DEFAULT_ALLOWED_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:5174',
  'http://127.0.0.1:5174',
  'https://client-chat-ui-production.up.railway.app',
  'https://admin-dashboard-production-df3d6636.up.railway.app',
  'https://core-api-production-c5118cb8.up.railway.app',
];

function getAllowedOrigins(): Set<string> {
  const fromEnv = (process.env.CORS_ORIGINS ?? '')
    .split(',')
    .map((o) => o.trim().replace(/\/$/, ''))
    .filter(Boolean);
  return new Set(fromEnv.length > 0 ? fromEnv : DEFAULT_ALLOWED_ORIGINS);
}

/** Global app configuration shared by main.ts and e2e tests. */
export function configureApp(app: INestApplication): INestApplication {
  const expressApp = app as unknown as NestExpressApplication;
  if (typeof expressApp.disable === 'function') {
    expressApp.disable('x-powered-by');
  }
  if (typeof expressApp.set === 'function') {
    // Railway Metal Edge routes across multiple edge/regional proxy hops (e.g., sin1 -> iad),
    // so trusting the full proxy chain resolves the real client IP from X-Forwarded-For.
    expressApp.set('trust proxy', true);
  }

  // Standard security headers on every response
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader(
      'Strict-Transport-Security',
      'max-age=31536000; includeSubDomains',
    );
    res.setHeader(
      'Permissions-Policy',
      'camera=(), microphone=(), geolocation=()',
    );
    next();
  });

  const allowedOrigins = getAllowedOrigins();
  app.enableCors({
    origin: (
      origin: string | undefined,
      callback: (err: Error | null, allow?: boolean) => void,
    ) => {
      // Allow non-browser / server-to-server requests (e.g., ai-booking-agent, curl)
      if (!origin) {
        callback(null, true);
        return;
      }
      const normalized = origin.replace(/\/$/, '');
      callback(null, allowedOrigins.has(normalized));
    },
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true, // strip unknown properties
      forbidNonWhitelisted: true, // reject requests with unknown properties
      transform: true,
    }),
  );

  // Đảm bảo thư mục lưu trữ ảnh tải lên tồn tại
  const uploadsDir = path.join(process.cwd(), 'uploads', 'properties');
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }

  // Cấu hình phục vụ file tĩnh /uploads/...
  if (typeof expressApp.useStaticAssets === 'function') {
    expressApp.useStaticAssets(path.join(process.cwd(), 'uploads'), {
      prefix: '/uploads/',
      setHeaders: (res: Response) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      },
    });
  }

  return app;
}

/** Sets up OpenAPI / Swagger UI at /api/docs unless DISABLE_SWAGGER=true. */
export function setupSwagger(app: INestApplication): void {
  if (process.env.DISABLE_SWAGGER === 'true') {
    return;
  }
  const config = new DocumentBuilder()
    .setTitle('Property Management API')
    .setDescription('Core API cho hệ thống quản lý bất động sản')
    .setVersion('1.0')
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document);
}
