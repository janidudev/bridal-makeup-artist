"use client";
import { useRef, useState, type ReactNode } from "react";
import {
  LazyMotion,
  domAnimation,
  AnimatePresence,
  m,
  useReducedMotion,
} from "motion/react";
import { ArrowLeft, ArrowRight } from "lucide-react";

export function EditorialSlider({
  children,
  label,
}: {
  children: ReactNode[];
  label: string;
}) {
  const [index, setIndex] = useState(0);
  const reduce = useReducedMotion();
  if (!children.length) return null;
  return (
    <section aria-label={label} className="ed-slider">
      <LazyMotion features={domAnimation}>
        <AnimatePresence mode="wait" initial={false}>
          <m.div
            key={index}
            initial={reduce ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? undefined : { opacity: 0, y: -6 }}
            transition={{ duration: reduce ? 0 : 0.18 }}
            aria-live="polite"
          >
            {children[index]}
          </m.div>
        </AnimatePresence>
      </LazyMotion>
      {children.length > 1 && (
        <div className="ed-slider-controls">
          <button
            type="button"
            aria-label={"Previous " + label}
            onClick={() =>
              setIndex((index - 1 + children.length) % children.length)
            }
          >
            <ArrowLeft size={18} />
          </button>
          <span>
            {index + 1} / {children.length}
          </span>
          <button
            type="button"
            aria-label={"Next " + label}
            onClick={() => setIndex((index + 1) % children.length)}
          >
            <ArrowRight size={18} />
          </button>
        </div>
      )}
    </section>
  );
}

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
import { Dialog } from "@/components/ui/dialog";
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
