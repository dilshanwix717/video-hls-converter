// src/videos/services/storage.service.ts
import {
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  S3Client,
  PutObjectCommand,
  DeleteObjectsCommand,
  ListObjectsV2Command,
} from '@aws-sdk/client-s3';
import { readFile } from 'fs/promises';
import * as path from 'path';

@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private readonly s3Client: S3Client;
  private readonly bucketName: string;
  private readonly publicUrl: string;

  constructor(private readonly config: ConfigService) {
    // Validate required config and TRIM whitespace
    const region = this.config.get<string>('AWS_REGION')?.trim();
    const accessKeyId = this.config.get<string>('AWS_ACCESS_KEY_ID')?.trim();
    const secretAccessKey = this.config
      .get<string>('AWS_SECRET_ACCESS_KEY')
      ?.trim();
    this.bucketName = this.config.get<string>('S3_BUCKET_NAME')?.trim() ?? '';
    this.publicUrl = this.config.get<string>('S3_PUBLIC_URL')?.trim() ?? '';

    // Log configuration status (without sensitive data)
    this.logger.log(`AWS Region: ${region || 'NOT SET'}`);
    this.logger.log(
      `Access Key ID: ${accessKeyId ? `SET (${accessKeyId.length} chars)` : 'NOT SET'}`,
    );
    this.logger.log(
      `Secret Key: ${secretAccessKey ? `SET (${secretAccessKey.length} chars)` : 'NOT SET'}`,
    );
    this.logger.log(`Bucket Name: ${this.bucketName || 'NOT SET'}`);
    this.logger.log(`Public URL: ${this.publicUrl || 'NOT SET'}`);

    if (!region || !accessKeyId || !secretAccessKey || !this.bucketName) {
      throw new Error(
        'Missing required AWS configuration. Check AWS_REGION, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, and S3_BUCKET_NAME',
      );
    }

    // Validate credential format
    if (!/^[A-Z0-9]{20}$/.test(accessKeyId)) {
      this.logger.error(
        `Invalid AWS_ACCESS_KEY_ID format. Expected 20 alphanumeric characters, got: ${accessKeyId.length} chars`,
      );
      throw new Error(
        'AWS_ACCESS_KEY_ID has invalid format. Check for whitespace or special characters.',
      );
    }

    if (secretAccessKey.length !== 40) {
      this.logger.error(
        `Invalid AWS_SECRET_ACCESS_KEY length. Expected 40 characters, got: ${secretAccessKey.length} chars`,
      );
      throw new Error(
        'AWS_SECRET_ACCESS_KEY has invalid length. Check for whitespace or line breaks.',
      );
    }

    // AWS S3 configuration
    this.s3Client = new S3Client({
      region,
      credentials: {
        accessKeyId,
        secretAccessKey,
      },
    });

    this.logger.log('AWS S3 storage initialized successfully');
  }

  /**
   * Upload a single file to storage
   */
  async uploadFile(
    localPath: string,
    remotePath: string,
    contentType: string,
  ): Promise<string> {
    try {
      this.logger.debug(`Reading file: ${localPath}`);
      const fileBuffer = await readFile(localPath);
      this.logger.debug(`File size: ${fileBuffer.length} bytes`);

      const command = new PutObjectCommand({
        Bucket: this.bucketName,
        Key: remotePath,
        Body: fileBuffer,
        ContentType: contentType,
      });

      this.logger.debug(`Uploading to S3: ${remotePath}`);
      await this.s3Client.send(command);

      const publicUrl = `${this.publicUrl}/${remotePath}`;
      this.logger.log(`✓ Uploaded: ${remotePath}`);

      return publicUrl;
    } catch (error) {
      this.logger.error(`Failed to upload ${remotePath}:`, error);

      // Provide more specific error messages
      if (error instanceof Error) {
        if (error.message.includes('ENOENT')) {
          throw new InternalServerErrorException(
            `File not found: ${localPath}`,
          );
        }
        if (error.message.includes('InvalidAccessKeyId')) {
          throw new InternalServerErrorException(
            'Invalid AWS credentials. Check AWS_ACCESS_KEY_ID',
          );
        }
        if (error.message.includes('SignatureDoesNotMatch')) {
          throw new InternalServerErrorException(
            'Invalid AWS credentials. Check AWS_SECRET_ACCESS_KEY',
          );
        }
        if (error.message.includes('NoSuchBucket')) {
          throw new InternalServerErrorException(
            `S3 bucket does not exist: ${this.bucketName}`,
          );
        }
        if (error.message.includes('AccessDenied')) {
          throw new InternalServerErrorException(
            'Access denied. Check S3 bucket permissions',
          );
        }
      }

      throw new InternalServerErrorException(
        `Failed to upload file: ${error instanceof Error ? error.message : 'Unknown error'}`,
      );
    }
  }

  /**
   * Upload all HLS files from a directory
   */
  async uploadHLSDirectory(
    localHlsDir: string,
    videoId: number,
  ): Promise<string> {
    const fs = await import('fs/promises');
    const remoteBasePath = `videos/${videoId}`;

    try {
      this.logger.log(`Starting HLS upload for video ${videoId}`);
      this.logger.debug(`Local directory: ${localHlsDir}`);

      // Verify directory exists
      try {
        await fs.access(localHlsDir);
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
      } catch (error) {
        throw new Error(`HLS directory not found: ${localHlsDir}`);
      }

      // Read directory contents
      const files = await fs.readdir(localHlsDir, { recursive: true });
      this.logger.log(`Found ${files.length} items in HLS directory`);

      const uploadPromises: Promise<string>[] = [];
      let fileCount = 0;

      for (const file of files) {
        if (typeof file !== 'string') continue;

        const localFilePath = path.join(localHlsDir, file);
        const stat = await fs.stat(localFilePath);

        if (stat.isFile()) {
          const remotePath = `${remoteBasePath}/${file}`;
          const contentType = this.getContentType(file);

          this.logger.debug(`Queuing upload: ${file} (${contentType})`);
          uploadPromises.push(
            this.uploadFile(localFilePath, remotePath, contentType),
          );
          fileCount++;
        }
      }

      if (fileCount === 0) {
        throw new Error('No files found in HLS directory to upload');
      }

      this.logger.log(`Uploading ${fileCount} files to S3...`);
      await Promise.all(uploadPromises);

      // Return the master playlist URL
      const masterPlaylistUrl = `${this.publicUrl}/${remoteBasePath}/master.m3u8`;
      this.logger.log(`✓ HLS upload complete for video ${videoId}`);
      this.logger.log(`Master playlist: ${masterPlaylistUrl}`);

      return masterPlaylistUrl;
    } catch (error) {
      this.logger.error(`Failed to upload HLS directory:`, error);

      // Provide detailed error context
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      throw new InternalServerErrorException(
        `Failed to upload HLS files to storage: ${errorMessage}`,
      );
    }
  }

  /**
   * Delete all files for a video
   */
  async deleteVideoFiles(videoId: number): Promise<void> {
    const remoteBasePath = `videos/${videoId}/`;

    try {
      this.logger.log(`Deleting files for video ${videoId}`);

      // List all objects with the video prefix
      const listCommand = new ListObjectsV2Command({
        Bucket: this.bucketName,
        Prefix: remoteBasePath,
      });

      const listedObjects = await this.s3Client.send(listCommand);

      if (!listedObjects.Contents || listedObjects.Contents.length === 0) {
        this.logger.warn(`No files found for video ${videoId}`);
        return;
      }

      // Delete all objects
      const deleteCommand = new DeleteObjectsCommand({
        Bucket: this.bucketName,
        Delete: {
          Objects: listedObjects.Contents.map((obj) => ({ Key: obj.Key })),
        },
      });

      await this.s3Client.send(deleteCommand);
      this.logger.log(
        `✓ Deleted ${listedObjects.Contents.length} files for video ${videoId}`,
      );
    } catch (error) {
      this.logger.error(`Failed to delete video files:`, error);
      // Don't throw - deletion is best effort
    }
  }

  /**
   * Get content type based on file extension
   */
  private getContentType(filename: string): string {
    const ext = path.extname(filename).toLowerCase();
    const contentTypes: Record<string, string> = {
      '.m3u8': 'application/vnd.apple.mpegurl',
      '.ts': 'video/mp2t',
      '.mp4': 'video/mp4',
    };
    return contentTypes[ext] || 'application/octet-stream';
  }
}
