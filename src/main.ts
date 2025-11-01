// src/main.ts
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';
import * as fs from 'fs';
import { VIDEO_CONFIG } from './config/video.config';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Register the global HTTP exception filter
  app.useGlobalFilters(new HttpExceptionFilter());

  // Enable global validation pipe for DTOs
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true, // Strip properties that don't have decorators
      forbidNonWhitelisted: true, // Throw error if non-whitelisted properties are present
      transform: true, // Automatically transform payloads to DTO instances
    }),
  );

  // Ensure upload directories exist
  const dirs = [VIDEO_CONFIG.uploadDir, VIDEO_CONFIG.outputDir];
  dirs.forEach((dir) => {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
      console.log(`Created directory: ${dir}`);
    }
  });

  // Enable CORS if needed
  app.enableCors();

  await app.listen(3000);
  console.log('Application is running on: http://localhost:3000');
}

bootstrap();
