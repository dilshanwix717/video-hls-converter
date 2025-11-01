import {
  Controller,
  Post,
  UseInterceptors,
  UploadedFile,
  Body,
  Get,
  Param,
  ParseIntPipe,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import * as path from 'path';
import { randomUUID } from 'crypto';
import { CreateVideoDto } from '../../application/dtos/create-video.dto';
import { CreateVideoUseCase } from '../../application/use-cases/create-video.usecase';
import { VIDEO_CONFIG } from '../../../config/video.config';
import {
  ParseFilePipeBuilder,
  HttpStatus,
  BadRequestException,
} from '@nestjs/common';
import { Video } from 'src/videos/domain/entities/video.entity';

@Controller('videos')
export class VideosController {
  constructor(private readonly createUseCase: CreateVideoUseCase) {}

  @Post()
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: VIDEO_CONFIG.uploadDir,
        filename: (req, file, cb) => {
          const uniqueName = `${randomUUID()}${path.extname(file.originalname)}`;
          cb(null, uniqueName);
        },
      }),
      limits: {
        fileSize: VIDEO_CONFIG.maxFileSizeMb * 1024 * 1024,
      },
    }),
  )
  async create(
    @Body() createDto: CreateVideoDto,
    @UploadedFile(
      new ParseFilePipeBuilder()
        .addFileTypeValidator({
          fileType: /video\/(mp4|mpeg|quicktime|x-msvideo|x-matroska)/,
          skipMagicNumbersValidation: true,
        })
        .addMaxSizeValidator({
          maxSize: VIDEO_CONFIG.maxFileSizeMb * 1024 * 1024,
        })
        .build({ errorHttpStatusCode: HttpStatus.UNPROCESSABLE_ENTITY }),
    )
    file: Express.Multer.File,
  ): Promise<Video> {
    if (!file) throw new BadRequestException('Video file is required');
    return this.createUseCase.execute(createDto, file);
  }

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    // simple read path could be handled by a use-case too
    // For brevity: direct repo access is possible via separate use-case
    return { id };
  }
}
