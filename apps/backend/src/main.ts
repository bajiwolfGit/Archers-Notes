import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { ValidationPipe } from '@nestjs/common';
import { JSON_BODY_LIMIT } from './posts/posts.constants.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  app.setGlobalPrefix('api');

  const allowedOrigins = ["http://localhost:3000", "https://archers-notes.vercel.app", ...(process.env.FRONTEND_URL ? [process.env.FRONTEND_URL] : []),];

  // Frontend is now 3000
  app.enableCors({
  origin: (origin, callback) => {
    // Allow requests with no origin (e.g., server-to-server or curl/Postman)
    if (!origin) return callback(null, true);

    const isAllowed =
      allowedOrigins.includes(origin) ||
      /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(origin);

    if (isAllowed) {
      return callback(null, true);
    }

    return callback(new Error(`Origin ${origin} not allowed by CORS`), false);
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
});

  // Post files are uploaded as multipart/form-data, but posts without files
  // can still be sent as JSON, and a long note can pass Express's default
  // 100kb limit.
  app.useBodyParser('json', { limit: JSON_BODY_LIMIT });

  app.useGlobalPipes(new ValidationPipe({whitelist: true, transform: true, }), );

  app.enableShutdownHooks();
  await app.listen(process.env.PORT ?? 5000);
}
void bootstrap();
