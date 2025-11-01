import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Video } from './domain/entities/video.entity';
import { TypeOrmVideoRepository } from './infrastructure/orm/typeorm-video.repository';
import { FFmpegService } from './infrastructure/ffmpeg/ffmpeg.service';
import { StorageService } from './infrastructure/storage/storage.service';
import { CreateVideoUseCase } from './application/use-cases/create-video.usecase';
import { VideosController } from './presentation/controllers/videos.controller';
import { ConfigModule } from '@nestjs/config';

@Module({
  imports: [TypeOrmModule.forFeature([Video]), ConfigModule],
  controllers: [VideosController],
  providers: [
    { provide: 'IVideoRepository', useClass: TypeOrmVideoRepository },
    FFmpegService,
    StorageService,
    CreateVideoUseCase,
  ],
  exports: [CreateVideoUseCase],
})
export class VideosModule {}
