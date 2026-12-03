import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

import type { ObjectStorage } from "./media.js";

/** S3Client'ın burada kullanılan kısmı (testte sahtesi verilir). */
export interface PutObjectSender {
  send(command: PutObjectCommand): Promise<unknown>;
}

export function createS3Storage(options: {
  client: PutObjectSender;
  bucket: string;
  /** true: SSE-S3 (AES256) istenir. MinIO'da KMS yapılandırması gerekir. */
  serverSideEncryption: boolean;
}): ObjectStorage {
  return {
    encrypted: options.serverSideEncryption,
    async putObject({ key, body, contentType }) {
      await options.client.send(
        new PutObjectCommand({
          Bucket: options.bucket,
          Key: key,
          Body: body,
          ContentType: contentType,
          ContentLength: body.byteLength,
          ...(options.serverSideEncryption ? { ServerSideEncryption: "AES256" } : {}),
        }),
      );
    },
  };
}

export function createS3Client(config: {
  endpoint: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  forcePathStyle: boolean;
}): S3Client {
  return new S3Client({
    endpoint: config.endpoint,
    region: config.region,
    forcePathStyle: config.forcePathStyle,
    credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
  });
}
