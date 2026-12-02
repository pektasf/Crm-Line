import { PutObjectCommand } from "@aws-sdk/client-s3";
import { describe, expect, it, vi } from "vitest";

import { createS3Storage } from "./s3-storage.js";

// Sahte S3/MinIO istemcisi: ağa çıkılmaz, gönderilen komut incelenir.
function fakeClient() {
  return { send: vi.fn<(command: PutObjectCommand) => Promise<unknown>>(async () => ({})) };
}

describe("createS3Storage", () => {
  it("nesneyi PutObjectCommand ile kovaya yükler", async () => {
    const client = fakeClient();
    const storage = createS3Storage({ client, bucket: "izgi-media", serverSideEncryption: false });
    const body = new Uint8Array([1, 2, 3]);

    await storage.putObject({ key: "meta-media/abc", body, contentType: "image/jpeg" });

    const command = client.send.mock.calls[0]![0];
    expect(command).toBeInstanceOf(PutObjectCommand);
    expect(command.input).toEqual({
      Bucket: "izgi-media",
      Key: "meta-media/abc",
      Body: body,
      ContentType: "image/jpeg",
      ContentLength: 3,
    });
    expect(storage.encrypted).toBe(false);
  });

  it("sunucu tarafı şifreleme açıksa AES256 ister ve encrypted=true bildirir", async () => {
    const client = fakeClient();
    const storage = createS3Storage({ client, bucket: "b", serverSideEncryption: true });

    await storage.putObject({ key: "k", body: new Uint8Array(), contentType: "x/y" });

    expect(client.send.mock.calls[0]![0].input.ServerSideEncryption).toBe("AES256");
    expect(storage.encrypted).toBe(true);
  });

  it("istemci hatasını yükseltir", async () => {
    const client = fakeClient();
    client.send.mockRejectedValue(new Error("minio down"));
    const storage = createS3Storage({ client, bucket: "b", serverSideEncryption: false });
    await expect(
      storage.putObject({ key: "k", body: new Uint8Array(), contentType: "x/y" }),
    ).rejects.toThrow("minio down");
  });
});
