"use client";
import { useState, type ReactNode } from "react";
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
export { GalleryImage } from "./gallery-image";
