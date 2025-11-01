// src/videos/dto/video-response.dto.ts
import { VideoStatus } from '../entities/video.entity';

export class VideoResponseDto {
  id: number;
  title: string;
  description?: string;
  status: VideoStatus;
  masterPlaylistUrl?: string;
  durationSeconds?: number;
  resolutions?: string[];
  createdAt: Date;
  updatedAt: Date;
}
