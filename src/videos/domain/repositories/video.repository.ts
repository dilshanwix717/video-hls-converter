// src/videos/domain/repositories/video.repository.ts
import { Video } from '../entities/video.entity';
import { VideoStatus } from '../video-status.enum';

export interface IVideoRepository {
  create(data: {
    title: string;
    originalFilename: string;
    fileSizeBytes: string;
    description?: string;
    status: VideoStatus;
    // add other fields you need on creation
  }): Promise<Video>;

  update(
    id: number,
    patch: Partial<{
      title: string;
      description?: string;
      status: VideoStatus;
      masterPlaylistUrl?: string;
      durationSeconds?: number;
      resolutions?: string[];
      errorMessage?: string;
      fileSizeBytes?: string;
    }>,
  ): Promise<void>;

  findById(id: number): Promise<Video | null>;
  // other repo methods...
}
