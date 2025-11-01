import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { VideoStatus } from '../video-status.enum';

@Entity({ name: 'videos' })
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
  @Index()
  status: VideoStatus;

  @Column({ type: 'text', nullable: true })
  masterPlaylistUrl?: string;

  @Column({ type: 'int', nullable: true })
  durationSeconds?: number;

  // store sizes as string because of big ints
  @Column({ type: 'bigint', nullable: true })
  fileSizeBytes?: string;

  @Column({ type: 'simple-array', nullable: true })
  resolutions?: string[];

  @Column({ type: 'text', nullable: true })
  errorMessage?: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
