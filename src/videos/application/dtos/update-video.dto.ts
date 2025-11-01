import { PartialType } from '@nestjs/mapped-types';
import { Type } from 'class-transformer';
import {
  IsOptional,
  IsString,
  IsEnum,
  IsNumber,
  IsArray,
  IsUrl,
} from 'class-validator';
import { CreateVideoDto } from './create-video.dto';
import { VideoStatus } from '../../entities/video.entity';

export class UpdateVideoDto extends PartialType(CreateVideoDto) {
  @IsOptional()
  @IsEnum(VideoStatus)
  status?: VideoStatus;

  @IsOptional()
  @IsString()
  errorMessage?: string;

  @IsOptional()
  @IsUrl()
  masterPlaylistUrl?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  durationSeconds?: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  resolutions?: string[];
}
