import { NextResponse } from "next/server";
import { productionMode } from "@/lib/backend/config";
import { json, respondError } from "@/lib/backend/http";
import { readMediaScope } from "@/lib/studio/reads";
import { artist } from "@/lib/backend/server";
import { loadImage } from "@/lib/backend/media";
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ key: string }> },
) {
  if (!productionMode) return json({ error: "Image unavailable." }, 404);
  try {
    const { key } = await params;
    if (!/^[0-9a-f-]{36}$/i.test(key))
      return json({ error: "Image unavailable." }, 404);
    const url = "/api/media/" + key;
    const scope = await readMediaScope(url);
    const publicImage = scope.public;
    if (
      !publicImage &&
      (!(await artist()) || (!scope.inspiration && !scope.portfolio))
    )
      return json({ error: "Image unavailable." }, 404);
    const bucket =
      publicImage || scope.portfolio
        ? "studio-portfolio"
        : "studio-inspiration";
    const image = await loadImage(bucket, key);
    if (
      !image ||
      image.statusCode !== 200 ||
      !["image/png", "image/jpeg", "image/webp"].includes(
        image.blob.contentType,
      )
    )
      return json({ error: "Image unavailable." }, 404);
    return new NextResponse(image.stream, {
      headers: {
        "Content-Type": image.blob.contentType,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": publicImage
          ? "public, max-age=300"
          : "private, no-store",
      },
    });
  } catch (error) {
    return respondError(error);
  }
}
