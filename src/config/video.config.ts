// src/videos/config/video.config.ts
export interface VideoConfig {
  maxFileSizeMb: number;
  allowedMimeTypes: string[];
  uploadDir: string;
  outputDir: string;
  hlsSegmentDuration: number;
  resolutions: Resolution[];
}

export interface Resolution {
  name: string;
  width: number;
  height: number;
  videoBitrate: string;
  audioBitrate: string;
}

export const VIDEO_CONFIG: VideoConfig = {
  maxFileSizeMb: 500, // 500MB max
  allowedMimeTypes: [
    'video/mp4',
    'video/mpeg',
    'video/quicktime',
    'video/x-msvideo',
    'video/x-matroska',
  ],
  uploadDir: './uploads/videos',
  outputDir: './uploads/hls',
  hlsSegmentDuration: 6, // 6 second segments
  resolutions: [
    {
      name: '1080p',
      width: 1920,
      height: 1080,
      videoBitrate: '5000k',
      audioBitrate: '192k',
    },
    {
      name: '720p',
      width: 1280,
      height: 720,
      videoBitrate: '2800k',
      audioBitrate: '128k',
    },
    {
      name: '480p',
      width: 854,
      height: 480,
      videoBitrate: '1400k',
      audioBitrate: '128k',
    },
    {
      name: '360p',
      width: 640,
      height: 360,
      videoBitrate: '800k',
      audioBitrate: '96k',
    },
  ],
};

// .env additions needed:
/*
# Storage Configuration
STORAGE_PROVIDER=r2  # or 's3'

# Cloudflare R2 (recommended - free 10GB, no egress fees)
R2_ACCOUNT_ID=your_account_id
R2_ACCESS_KEY_ID=your_access_key
R2_SECRET_ACCESS_KEY=your_secret_key
R2_BUCKET_NAME=your_bucket_name
R2_PUBLIC_URL=https://your-bucket.r2.dev  # or custom domain

# AWS S3 (alternative)
AWS_REGION=us-east-1
AWS_ACCESS_KEY_ID=your_access_key
AWS_SECRET_ACCESS_KEY=your_secret_key
S3_BUCKET_NAME=your_bucket_name
S3_PUBLIC_URL=https://your-bucket.s3.amazonaws.com

# Video Processing
MAX_UPLOAD_SIZE_MB=500
*/
