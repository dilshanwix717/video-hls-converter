// src/app.module.ts
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
// TypeOrmModule integrates TypeORM (ORM) with Nest
import { TypeOrmModule } from '@nestjs/typeorm';
import { VideosModule } from './videos/videos.module';

@Module({
  imports: [
    // Loads environment variables from a .env file and makes ConfigService available globally
    ConfigModule.forRoot({ isGlobal: true }),

    // Configure TypeORM asynchronously (so we can use ConfigService to read env vars)
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule], // we need ConfigModule available in the factory
      inject: [ConfigService], // inject ConfigService into useFactory
      useFactory: (config: ConfigService) => ({
        type: 'mysql', // database type
        host: config.get('DB_HOST'), // reads DB_HOST from .env
        port: +config.get('DB_PORT'), // NOTE: ConfigService returns string by default
        username: config.get('DB_USER'),
        password: config.get('DB_PASS'),
        database: config.get('DB_NAME'),
        // Entities pattern: tells TypeORM where to find entity classes
        entities: [__dirname + '/**/*.entity{.ts,.js}'],
        synchronize: true, // auto-sync DB schema in development (DO NOT use in production)
        logging: true, // logs SQL queries - useful for dev/debugging
      }),
    }),

    VideosModule,
  ],
})
export class AppModule {}
