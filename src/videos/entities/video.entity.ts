// src/videos/entities/video.entity.ts
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export enum VideoStatus {
  UPLOADING = 'uploading',
  PROCESSING = 'processing',
  READY = 'ready',
  FAILED = 'failed',
}

@Entity('videos')
export class Video {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ length: 255 })
  title: string;

  @Column({ length: 255 })
  originalFilename: string;

  @Column({ type: 'text', nullable: true })
  description?: string;

  @Column({
    type: 'enum',
    enum: VideoStatus,
    default: VideoStatus.UPLOADING,
  })
  status: VideoStatus;

  @Column({ type: 'text', nullable: true })
  masterPlaylistUrl?: string;

  @Column({ type: 'int', nullable: true })
  durationSeconds?: number;

  @Column({ type: 'bigint', nullable: true })
  fileSizeBytes?: string; // stored as string to handle large numbers

  @Column({ type: 'simple-array', nullable: true })
  resolutions?: string[]; // e.g., ['1920x1080', '1280x720', '640x360']

  @Column({ type: 'text', nullable: true })
  errorMessage?: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
