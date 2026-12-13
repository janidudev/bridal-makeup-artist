"use client";
// Kept apart from editorial-interactions.tsx so pages that only need the lightbox do not
// download the animation library used by the slider.
import { useRef, useState, type ReactNode } from "react";
import { Dialog } from "@/components/ui/dialog";

export function GalleryImage({
  src,
  alt,
  children,
}: {
  src: string;
  alt: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button
        ref={trigger}
        className="ed-gallery-image"
        type="button"
        aria-label={"View " + alt}
        onClick={() => setOpen(true)}
      >
        {children}
      </button>
      {open && (
        <GalleryDialog
          src={src}
          alt={alt}
          close={() => {
            setOpen(false);
            requestAnimationFrame(() => trigger.current?.focus());
          }}
        />
      )}
    </>
  );
}
function GalleryDialog({
  src,
  alt,
  close,
}: {
  src: string;
  alt: string;
  close: () => void;
}) {
  return (
    <Dialog
      open
      onChange={(value) => {
        if (!value) close();
      }}
      title={alt}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        className="w-full max-h-[73svh] object-contain"
      />
    </Dialog>
  );
}
