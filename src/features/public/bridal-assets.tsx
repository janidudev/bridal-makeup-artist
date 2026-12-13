import Image from "next/image";
import type { Workspace } from "@/lib/model";
import collection from "./bridal-assets.json";

export type BridalPhoto = { src: string; alt: string; section: string };
export const bridalPhotos: BridalPhoto[] = collection;
export const sectionPhotos = (section: string) =>
  bridalPhotos.filter((photo) => photo.section === section);

export function bridalPortfolio(items: Workspace["website"]["portfolio"]) {
  const photos = new Map(
    items
      .filter(({ src }) => !["/bridal-editorial.webp", "/bridal-portrait.webp"].includes(src))
      .map(({ src, alt }) => [src, { src, alt, section: "portfolio", stock: false }]),
  );
  for (const photo of sectionPhotos("portfolio")) {
    photos.set(photo.src, { ...photo, stock: true });
  }
  return [...photos.values()];
}

export function BridalImage({
  photo,
  sizes,
  priority = false,
  eager = false,
}: {
  photo: BridalPhoto;
  sizes: string;
  priority?: boolean;
  eager?: boolean;
}) {
  return (
    <Image
      src={photo.src}
      alt={photo.alt}
      fill
      sizes={sizes}
      preload={priority}
      loading={eager && !priority ? "eager" : undefined}
      unoptimized={photo.src.startsWith("/api/")}
    />
  );
}
