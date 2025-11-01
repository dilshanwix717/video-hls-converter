// src/videos/services/ffmpeg.service.ts
import {
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { spawn } from 'child_process';
import * as path from 'path';
import * as fs from 'fs/promises';
import { VIDEO_CONFIG, Resolution } from '../../../config/video.config';

export interface FFmpegMetadata {
  durationSeconds: number;
  width: number;
  height: number;
  bitrate: number;
  hasAudio: boolean; // Add this field
}

/** Types that match ffprobe JSON structure (partial) */
type FFprobeFormat = {
  duration?: string;
  bit_rate?: string;
};

type FFprobeStream = {
  width?: number;
  height?: number;
  codec_type?: string;
  // other properties omitted
};

type FFprobeOutput = {
  streams?: FFprobeStream[];
  format?: FFprobeFormat;
};

@Injectable()
export class FFmpegService {
  private readonly logger = new Logger(FFmpegService.name);

  /**
   * Type guard for ffprobe output
   */
  private isFFprobeOutput(obj: unknown): obj is FFprobeOutput {
    if (typeof obj !== 'object' || obj === null) return false;
    // at least one of these keys should exist in ffprobe output
    return 'format' in obj || 'streams' in obj;
  }

  /**
   * Extract video metadata using ffprobe
   */

  async getVideoMetadata(inputPath: string): Promise<FFmpegMetadata> {
    return new Promise((resolve, reject) => {
      const args = [
        '-v',
        'error',
        '-show_entries',
        'format=duration,bit_rate:stream=width,height,codec_type',
        '-of',
        'json',
        inputPath,
      ];

      const ffprobe = spawn('ffprobe', args);
      let stdout = '';
      let stderr = '';

      ffprobe.stdout.on('data', (data: Buffer) => {
        stdout += data.toString();
      });

      ffprobe.stderr.on('data', (data: Buffer) => {
        stderr += data.toString();
      });

      ffprobe.on('close', (code: number) => {
        if (code !== 0) {
          this.logger.error(`ffprobe error: ${stderr}`);
          reject(new Error(`ffprobe exited with code ${code}`));
          return;
        }

        try {
          const parsed: unknown = JSON.parse(stdout);

          if (!this.isFFprobeOutput(parsed)) {
            this.logger.error('ffprobe output shape unexpected', parsed);
            reject(new Error('Unexpected ffprobe output'));
            return;
          }

          const metadata = parsed;

          // Find first video stream
          const videoStream = metadata.streams?.find(
            (s) => typeof s.width === 'number' && typeof s.height === 'number',
          );

          // Check if audio stream exists
          const hasAudio =
            metadata.streams?.some((s) => s.codec_type === 'audio') ?? false;

          const durationSeconds = Math.floor(
            Number(metadata.format?.duration ?? 0),
          );

          const width = videoStream?.width ?? 0;
          const height = videoStream?.height ?? 0;
          const bitrate = Number(metadata.format?.bit_rate ?? 0);

          resolve({
            durationSeconds,
            width,
            height,
            bitrate,
            hasAudio,
          });
        } catch (error) {
          this.logger.error('Failed to parse ffprobe output', error);
          reject(new Error('Failed to parse ffprobe output'));
        }
      });

      ffprobe.on('error', (err: Error) => {
        this.logger.error('ffprobe spawn error', err);
        reject(new Error('Failed to start ffprobe process'));
      });
    });
  }

  /**
   * Transcode video to HLS with multiple resolutions
   */
  async transcodeToHLS(
    inputPath: string,
    outputDir: string,
  ): Promise<string[]> {
    await fs.mkdir(outputDir, { recursive: true });

    const metadata = await this.getVideoMetadata(inputPath);
    const sourceHeight = metadata.height;

    const targetResolutions = VIDEO_CONFIG.resolutions.filter(
      (res) => res.height <= sourceHeight,
    );

    if (targetResolutions.length === 0) {
      throw new InternalServerErrorException(
        'Source video resolution too low for transcoding',
      );
    }

    this.logger.log(
      `Transcoding to resolutions: ${targetResolutions
        .map((r) => r.name)
        .join(', ')} ${metadata.hasAudio ? '(with audio)' : '(video only)'}`,
    );

    const ffmpegArgs = this.buildFFmpegArgs(
      inputPath,
      outputDir,
      targetResolutions,
      metadata.hasAudio, // Pass the audio detection flag
    );

    await this.executeFFmpeg(ffmpegArgs);

    await this.generateMasterPlaylist(outputDir, targetResolutions);

    return targetResolutions.map((r) => `${r.width}x${r.height}`);
  }

  /**
   * Build FFmpeg arguments for multi-resolution HLS
   */
  private buildFFmpegArgs(
    inputPath: string,
    outputDir: string,
    resolutions: Resolution[],
    hasAudio: boolean, // Add this parameter
  ): string[] {
    const args: string[] = ['-i', inputPath];

    // Add video and audio streams for each resolution
    resolutions.forEach((res, index) => {
      // Video stream
      args.push(
        '-map',
        '0:v:0',
        `-c:v:${index}`,
        'libx264',
        `-b:v:${index}`,
        res.videoBitrate,
        `-s:v:${index}`,
        `${res.width}x${res.height}`,
        `-profile:v:${index}`,
        'main',
        '-preset',
        'medium',
        '-g',
        '48',
        '-sc_threshold',
        '0',
      );

      // Audio stream - only if audio exists
      if (hasAudio) {
        args.push(
          '-map',
          '0:a:0',
          `-c:a:${index}`,
          'aac',
          `-b:a:${index}`,
          res.audioBitrate,
          '-ac',
          '2',
        );
      }
    });

    // HLS settings
    args.push(
      '-f',
      'hls',
      '-hls_time',
      VIDEO_CONFIG.hlsSegmentDuration.toString(),
      '-hls_playlist_type',
      'vod',
      '-hls_segment_filename',
      path.join(outputDir, `stream_%v/segment_%03d.ts`),
      '-master_pl_name',
      'master.m3u8',
    );

    // Variant streams definition - adjust based on audio presence
    const variantStreams = hasAudio
      ? resolutions.map((res, i) => `v:${i},a:${i},name:${res.name}`).join(' ')
      : resolutions.map((res, i) => `v:${i},name:${res.name}`).join(' ');

    args.push('-var_stream_map', variantStreams);

    // Output pattern
    args.push(path.join(outputDir, 'stream_%v/playlist.m3u8'));

    return args;
  }

  /**
   * Execute FFmpeg command
   */
  private executeFFmpeg(args: string[]): Promise<void> {
    return new Promise((resolve, reject) => {
      this.logger.log(`Executing: ffmpeg ${args.join(' ')}`);

      const ffmpeg = spawn('ffmpeg', args);
      let stderr = '';

      ffmpeg.stderr.on('data', (data: Buffer) => {
        stderr += data.toString();
        // optionally parse progress lines from stderr here
      });

      ffmpeg.on('close', (code: number) => {
        if (code !== 0) {
          this.logger.error(`FFmpeg error: ${stderr}`);
          reject(
            new InternalServerErrorException(
              `FFmpeg transcoding failed with code ${code}`,
            ),
          );
          return;
        }

        this.logger.log('FFmpeg transcoding completed successfully');
        resolve();
      });

      ffmpeg.on('error', (error: Error) => {
        this.logger.error(`FFmpeg spawn error:`, error);
        reject(
          new InternalServerErrorException('Failed to start FFmpeg process'),
        );
      });
    });
  }

  /**
   * Generate master playlist (FFmpeg creates per-variant playlists)
   */
  private async generateMasterPlaylist(
    outputDir: string,
    resolutions: Resolution[],
  ): Promise<void> {
    // FFmpeg with -master_pl_name should create this automatically,
    // but we'll verify or regenerate if needed
    const masterPath = path.join(outputDir, 'master.m3u8');

    try {
      await fs.access(masterPath);
      this.logger.log('Master playlist exists');
    } catch {
      this.logger.warn('Master playlist missing, creating manually');

      let content = '#EXTM3U\n#EXT-X-VERSION:3\n\n';

      for (let i = 0; i < resolutions.length; i++) {
        const res = resolutions[i];

        // Convert videoBitrate (e.g. "1500k" or "1500") into bps
        const bandwidth = this.parseKbpsStringToBps(res.videoBitrate);

        content += `#EXT-X-STREAM-INF:BANDWIDTH=${bandwidth},RESOLUTION=${res.width}x${res.height},NAME="${res.name}"\n`;
        content += `stream_${i}/playlist.m3u8\n\n`;
      }

      await fs.writeFile(masterPath, content, 'utf-8');
    }
  }

  /**
   * Helper: parse bitrate strings like '1500k' or '1500' into bps (number)
   */
  private parseKbpsStringToBps(value?: string): number {
    if (!value) return 0;
    // Remove non-digits and parse integer
    const digitsOnly = value.replace(/[^\d]/g, '');
    const kbps = Number(digitsOnly || 0);
    if (Number.isNaN(kbps)) return 0;
    return Math.max(0, Math.floor(kbps * 1000)); // convert kbps -> bps
  }
}
