import {
  Injectable,
  Logger,
  BadRequestException,
  InternalServerErrorException,
  Inject,
} from '@nestjs/common';
import type { IVideoRepository } from '../../domain/repositories/video.repository';
import { FFmpegService } from '../../infrastructure/ffmpeg/ffmpeg.service';
import { StorageService } from '../../infrastructure/storage/storage.service';
import { CreateVideoDto } from '../dtos/create-video.dto';
import * as fs from 'fs/promises';
import * as path from 'path';
import { VIDEO_CONFIG } from '../../../config/video.config';
import { VideoStatus } from '../../domain/video-status.enum';
import { Video } from 'src/videos/entities/video.entity';

@Injectable()
export class CreateVideoUseCase {
  private readonly logger = new Logger(CreateVideoUseCase.name);
  constructor(
    @Inject('IVideoRepository') private readonly repo: IVideoRepository,
    private readonly ffmpeg: FFmpegService,
    private readonly storage: StorageService,
  ) {}

  /**
   * Synchronously creates and processes a video.
   * In future, you can expose an async path that enqueues processing.
   */
  async execute(
    dto: CreateVideoDto,
    file: Express.Multer.File,
  ): Promise<Video> {
    if (!file) throw new BadRequestException('Video file is required');

    const uploadPath = file.path;

    // Save initial record
    const video = await this.repo.create({
      ...dto,
      originalFilename: file.originalname,
      fileSizeBytes: String(file.size),
      status: VideoStatus.PROCESSING,
    });

    try {
      // Validate file exists
      await fs.access(uploadPath);

      // get metadata
      const metadata = await this.ffmpeg.getVideoMetadata(uploadPath);

      // create output dir
      const outputDir = path.join(VIDEO_CONFIG.outputDir, String(video.id));
      await fs.mkdir(outputDir, { recursive: true });

      // transcode
      const resolutions = await this.ffmpeg.transcodeToHLS(
        uploadPath,
        outputDir,
      );

      // upload
      const masterPlaylistUrl = await this.storage.uploadHLSDirectory(
        outputDir,
        video.id,
      );

      // update repository
      await this.repo.update(video.id, {
        status: VideoStatus.READY,
        masterPlaylistUrl,
        durationSeconds: metadata.durationSeconds,
        resolutions,
      });

      // cleanup local
      await this.cleanupLocal(uploadPath, outputDir);

      // make sure the repository returns a properly typed Video
      const stored = await this.repo.findById(video.id);
      return stored as Video;
    } catch (err) {
      this.logger.error('processing failed', err);
      await this.repo.update(video.id, {
        status: VideoStatus.FAILED,
        errorMessage: err instanceof Error ? err.message : 'Unknown error',
      });
      // attempt cleanup
      try {
        await fs.rm(uploadPath, { force: true });
      } catch {
        /* empty */
      }
      throw new InternalServerErrorException('Failed to process video');
    }
  }

  private async cleanupLocal(uploadPath: string, outputDir?: string) {
    try {
      await fs.rm(uploadPath, { force: true });
    } catch {
      /* empty */
    }
    if (outputDir) {
      try {
        await fs.rm(outputDir, { recursive: true, force: true });
      } catch {
        /* empty */
      }
    }
  }
}
