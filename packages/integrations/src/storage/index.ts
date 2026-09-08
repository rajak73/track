import { promises as fs } from "node:fs";
import fsSync, { type Dirent } from "node:fs";
import path from "node:path";
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { signStorageKey } from "./keys";

export * from "./keys";

/** How long a signed media URL stays valid by default. */
export const DEFAULT_SIGNED_URL_TTL_SEC = 15 * 60;

export interface StoredObject {
  key: string;
  url: string;
  sizeBytes: number;
  mimeType: string;
}

export interface ObjectMetadata {
  key: string;
  sizeBytes: number;
  mimeType: string;
  lastModified: Date | null;
}

export interface StorageDriver {
  readonly name: string;
  put(key: string, bytes: Buffer, mimeType: string): Promise<StoredObject>;
  get(key: string): Promise<Buffer | null>;
  delete(key: string): Promise<void>;
  /**
   * Canonical URL for an object. Objects are private by default: this URL is authorized by
   * the caller's session, or by a signature from `signedUrl`.
   */
  publicUrl(key: string): string;
  /** Time-limited URL usable without a session (external platform fetch, share link). */
  signedUrl(key: string, expiresInSec?: number): Promise<string>;
  head(key: string): Promise<ObjectMetadata | null>;
  /** Keys under a prefix, for lifecycle cleanup. */
  list(prefix: string, limit?: number): Promise<ObjectMetadata[]>;
}

function safeKey(key: string): string {
  const norm = key.replace(/\\/g, "/").replace(/^\/+/, "");
  if (norm.includes("..") || !/^[a-zA-Z0-9/_\-.]+$/.test(norm)) throw new Error(`Unsafe storage key: ${key}`);
  return norm;
}

export class LocalStorageDriver implements StorageDriver {
  readonly name = "local";
  constructor(
    private readonly rootDir: string,
    private readonly baseUrl: string,
  ) {}

  private resolve(key: string): string {
    const full = path.resolve(this.rootDir, safeKey(key));
    if (!full.startsWith(path.resolve(this.rootDir))) throw new Error("Path traversal blocked");
    return full;
  }

  async put(key: string, bytes: Buffer, mimeType: string): Promise<StoredObject> {
    const k = safeKey(key);
    const full = this.resolve(k);
    await fs.mkdir(path.dirname(full), { recursive: true });
    await fs.writeFile(full, bytes);
    return { key: k, url: this.publicUrl(k), sizeBytes: bytes.length, mimeType };
  }

  async get(key: string): Promise<Buffer | null> {
    try {
      return await fs.readFile(this.resolve(key));
    } catch {
      return null;
    }
  }

  async delete(key: string): Promise<void> {
    await fs.rm(this.resolve(key), { force: true });
  }

  publicUrl(key: string): string {
    return `${this.baseUrl.replace(/\/$/, "")}/media/${safeKey(key)}`;
  }

  async signedUrl(key: string, expiresInSec = DEFAULT_SIGNED_URL_TTL_SEC): Promise<string> {
    const k = safeKey(key);
    const exp = Math.floor(Date.now() / 1000) + expiresInSec;
    return `${this.publicUrl(k)}?exp=${exp}&sig=${signStorageKey(k, exp)}`;
  }

  async head(key: string): Promise<ObjectMetadata | null> {
    try {
      const stat = await fs.stat(this.resolve(key));
      return {
        key: safeKey(key),
        sizeBytes: stat.size,
        mimeType: "application/octet-stream",
        lastModified: stat.mtime,
      };
    } catch {
      return null;
    }
  }

  async list(prefix: string, limit = 1000): Promise<ObjectMetadata[]> {
    const root = path.resolve(this.rootDir);
    const start = path.resolve(root, safeKey(prefix));
    const out: ObjectMetadata[] = [];
    const walk = async (dir: string): Promise<void> => {
      if (out.length >= limit) return;
      let entries: Dirent[];
      try {
        entries = await fs.readdir(dir, { withFileTypes: true });
      } catch {
        return;
      }
      for (const entry of entries) {
        if (out.length >= limit) return;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) await walk(full);
        else {
          const stat = await fs.stat(full);
          out.push({
            key: path.relative(root, full).split(path.sep).join("/"),
            sizeBytes: stat.size,
            mimeType: "application/octet-stream",
            lastModified: stat.mtime,
          });
        }
      }
    };
    await walk(start);
    return out;
  }
}

export class S3StorageDriver implements StorageDriver {
  readonly name = "s3";
  private client: S3Client;
  constructor(
    private readonly opts: { bucket: string; region: string; endpoint?: string; accessKeyId: string; secretAccessKey: string; publicUrl?: string; appUrl?: string },
  ) {
    this.client = new S3Client({
      region: opts.region,
      endpoint: opts.endpoint || undefined,
      forcePathStyle: Boolean(opts.endpoint),
      credentials: { accessKeyId: opts.accessKeyId, secretAccessKey: opts.secretAccessKey },
    });
  }

  async put(key: string, bytes: Buffer, mimeType: string): Promise<StoredObject> {
    const k = safeKey(key);
    // No ACL is set: S3 and R2 default to private, which is what customer media must be.
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.opts.bucket,
        Key: k,
        Body: bytes,
        ContentType: mimeType,
        Metadata: { "uploaded-by": "growthos" },
      }),
    );
    return { key: k, url: this.publicUrl(k), sizeBytes: bytes.length, mimeType };
  }

  async get(key: string): Promise<Buffer | null> {
    try {
      const res = await this.client.send(new GetObjectCommand({ Bucket: this.opts.bucket, Key: safeKey(key) }));
      const bytes = await res.Body?.transformToByteArray();
      return bytes ? Buffer.from(bytes) : null;
    } catch {
      return null;
    }
  }

  async delete(key: string): Promise<void> {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.opts.bucket, Key: safeKey(key) }));
  }

  /**
   * Canonical URL for an object, authorized by the caller's session.
   *
   * Customer media lives in a PRIVATE bucket — `put` deliberately sets no ACL — so a direct
   * bucket URL is not viewable by a browser; it 403s. The URL therefore points at the app's
   * own /media route, which checks the session and then streams the bytes back. That keeps
   * `publicUrl` meaning the same thing on local disk and on S3/R2.
   *
   * S3_PUBLIC_URL is the deliberate exception: setting it says "this bucket (or the CDN in
   * front of it) is genuinely public, serve from there".
   */
  publicUrl(key: string): string {
    const k = safeKey(key);
    if (this.opts.publicUrl) return `${this.opts.publicUrl.replace(/\/$/, "")}/${k}`;
    return `${(this.opts.appUrl ?? "").replace(/\/$/, "")}/media/${k}`;
  }

  async signedUrl(key: string, expiresInSec = DEFAULT_SIGNED_URL_TTL_SEC): Promise<string> {
    return getSignedUrl(
      this.client,
      new GetObjectCommand({ Bucket: this.opts.bucket, Key: safeKey(key) }),
      { expiresIn: expiresInSec },
    );
  }

  async head(key: string): Promise<ObjectMetadata | null> {
    try {
      const res = await this.client.send(
        new HeadObjectCommand({ Bucket: this.opts.bucket, Key: safeKey(key) }),
      );
      return {
        key: safeKey(key),
        sizeBytes: res.ContentLength ?? 0,
        mimeType: res.ContentType ?? "application/octet-stream",
        lastModified: res.LastModified ?? null,
      };
    } catch {
      return null;
    }
  }

  async list(prefix: string, limit = 1000): Promise<ObjectMetadata[]> {
    const res = await this.client.send(
      new ListObjectsV2Command({
        Bucket: this.opts.bucket,
        Prefix: safeKey(prefix),
        MaxKeys: Math.min(limit, 1000),
      }),
    );
    return (res.Contents ?? []).map((o) => ({
      key: o.Key ?? "",
      sizeBytes: o.Size ?? 0,
      mimeType: "application/octet-stream",
      lastModified: o.LastModified ?? null,
    }));
  }
}

/**
 * Walks up from cwd to the pnpm workspace root so relative storage paths are stable across
 * apps/ and packages/.
 *
 * The depth matters more than it looks. Next's standalone server begins with
 * `process.chdir(__dirname)`, which lands the process at
 * `apps/web/.next/standalone/apps/web` — six levels below the workspace root. A shallower
 * search silently falls back to `start`, and every locally-stored image then 404s under the
 * production start command while working perfectly under `next start`.
 */
export function workspaceRoot(start = process.cwd()): string {
  let dir = start;
  for (let i = 0; i < 12; i++) {
    if (fsSync.existsSync(path.join(dir, "pnpm-workspace.yaml"))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return start;
}

/**
 * Whether object storage will actually be used, answered by the same condition the factory uses.
 *
 * Provider health used to re-derive this from `STORAGE_DRIVER` and `S3_BUCKET` alone. Configure
 * those two without credentials and the status board reported "LIVE · s3" while every byte was
 * being written to a container's local disk — the one failure an operator most needs to see.
 * Both callers now read this, so they cannot disagree.
 */
export function s3Configured(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(
    env.STORAGE_DRIVER === "s3" &&
      env.S3_BUCKET &&
      env.S3_ACCESS_KEY_ID &&
      env.S3_SECRET_ACCESS_KEY,
  );
}

let cached: StorageDriver | null = null;
export function getStorage(env: NodeJS.ProcessEnv = process.env): StorageDriver {
  if (cached) return cached;
  if (s3Configured(env)) {
    cached = new S3StorageDriver({
      bucket: env.S3_BUCKET!,
      region: env.S3_REGION ?? "auto",
      endpoint: env.S3_ENDPOINT,
      accessKeyId: env.S3_ACCESS_KEY_ID!,
      secretAccessKey: env.S3_SECRET_ACCESS_KEY!,
      publicUrl: env.S3_PUBLIC_URL,
      appUrl: env.APP_URL ?? "http://localhost:3000",
    });
  } else {
    cached = new LocalStorageDriver(path.resolve(workspaceRoot(), env.STORAGE_LOCAL_DIR ?? "./storage"), env.APP_URL ?? "http://localhost:3000");
  }
  return cached;
}

export function resetStorageCache(): void {
  cached = null;
}

export const ALLOWED_UPLOAD_MIME: Record<string, { ext: string; kind: "IMAGE" | "VIDEO" | "AUDIO" | "FONT" | "DOCUMENT" }> = {
  "image/png": { ext: "png", kind: "IMAGE" },
  "image/jpeg": { ext: "jpg", kind: "IMAGE" },
  "image/webp": { ext: "webp", kind: "IMAGE" },
  "video/mp4": { ext: "mp4", kind: "VIDEO" },
  "video/quicktime": { ext: "mov", kind: "VIDEO" },
  "audio/mpeg": { ext: "mp3", kind: "AUDIO" },
  "audio/wav": { ext: "wav", kind: "AUDIO" },
  "font/ttf": { ext: "ttf", kind: "FONT" },
  "font/otf": { ext: "otf", kind: "FONT" },
  "application/pdf": { ext: "pdf", kind: "DOCUMENT" },
};
export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

/** Sniff magic bytes so a renamed file cannot spoof its MIME type. */
export function sniffMime(bytes: Buffer): string | null {
  if (bytes.length < 12) return null;
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return "image/jpeg";
  if (bytes.subarray(0, 4).toString() === "RIFF" && bytes.subarray(8, 12).toString() === "WEBP") return "image/webp";
  if (bytes.subarray(0, 4).toString() === "RIFF" && bytes.subarray(8, 12).toString() === "WAVE") return "audio/wav";
  if (bytes.subarray(4, 8).toString() === "ftyp") {
    const brand = bytes.subarray(8, 12).toString();
    return brand.startsWith("qt") ? "video/quicktime" : "video/mp4";
  }
  if (bytes.subarray(0, 3).toString() === "ID3" || (bytes[0] === 0xff && (bytes[1]! & 0xe0) === 0xe0)) return "audio/mpeg";
  if (bytes.subarray(0, 4).toString() === "%PDF") return "application/pdf";
  if (bytes[0] === 0x00 && bytes[1] === 0x01 && bytes[2] === 0x00 && bytes[3] === 0x00) return "font/ttf";
  if (bytes.subarray(0, 4).toString() === "OTTO") return "font/otf";
  return null;
}
