import "server-only";
import { del, get, put } from "@vercel/blob";
import { randomUUID } from "node:crypto";
import { DomainError } from "@/lib/domain-error";
import { readMediaScope } from "@/lib/studio/reads";
import { environment } from "./config";
import { sql } from "./db";

type Bucket = "studio-inspiration" | "studio-portfolio";
export type Upload = string;

// A private store serves both namespaces. Only currently published portfolio media
// is available without an owner session through the application media route.
export async function persistImage(
  src: string,
  bucket: Bucket,
  uploads: Upload[],
) {
  if (!src.startsWith("data:")) return src;
  const match = /^data:image\/(jpeg|png|webp);base64,([a-zA-Z0-9+/=]+)$/.exec(
    src,
  );
  if (!match || match[2].length > Math.ceil((5 * 1024 * 1024) / 3) * 4)
    throw new DomainError("Choose a valid JPG, PNG or WebP image up to 5 MB.");
  const input = Buffer.from(match[2], "base64");
  if (input.length > 5 * 1024 * 1024)
    throw new DomainError("Choose an image up to 5 MB.");
  let image: Buffer;
  try {
    const { default: sharp } = await import("sharp");
    const decoder = sharp(input, {
      limitInputPixels: 25_000_000,
      failOn: "warning",
    });
    const metadata = await decoder.metadata();
    if (metadata.format !== match[1]) throw new Error("Image format mismatch");
    image = await decoder
      .rotate()
      .resize(2000, 2000, {
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 84 })
      .toBuffer();
  } catch {
    throw new DomainError("Choose a valid JPG, PNG or WebP image.");
  }
  const key = randomUUID();
  const pathname = bucket + "/" + key;
  await sql()`insert into studio.media_uploads(pathname) values (${pathname})`;
  uploads.push(pathname);
  await put(pathname, image, {
    access: "private",
    contentType: "image/webp",
    token: environment.blobToken,
  });
  return "/api/media/" + key;
}

export function loadImage(bucket: Bucket, key: string) {
  return get(bucket + "/" + key, {
    access: "private",
    token: environment.blobToken,
  });
}

export async function rollbackUploads(uploads: Upload[]) {
  await Promise.allSettled(
    uploads.map(async (pathname) => {
      await del(pathname, { token: environment.blobToken });
      await sql()`delete from studio.media_uploads where pathname=${pathname}`;
    }),
  );
}

export async function cleanAbandonedUploads() {
  const rows = await sql()<{ pathname: string }[]>`
    select pathname from studio.media_uploads
    where created_at < now() - interval '24 hours'
    order by created_at limit 25`;
  for (const { pathname } of rows) {
    const [bucket, key] = pathname.split("/");
    const scope = await readMediaScope("/api/media/" + key);
    const inUse =
      bucket === "studio-portfolio"
        ? scope.public || scope.portfolio
        : scope.inspiration;
    if (inUse) {
      // Keep tracking referenced blobs so a later removal can be cleaned up.
      await sql()`update studio.media_uploads set created_at=now()
        where pathname=${pathname}`;
    } else {
      await del(pathname, { token: environment.blobToken });
      await sql()`delete from studio.media_uploads where pathname=${pathname}`;
    }
  }
}
