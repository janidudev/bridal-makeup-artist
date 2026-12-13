"use client";
import { useRef, useState, type ReactNode } from "react";
import {
  LazyMotion,
  MotionConfig,
  domAnimation,
  m,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "motion/react";
export const editorialEase = [0.22, 1, 0.36, 1] as const;
export function MotionProvider({ children }: { children: ReactNode }) {
  return (
    <LazyMotion features={domAnimation}>
      <MotionConfig reducedMotion="user" transition={{ ease: editorialEase }}>
        {children}
      </MotionConfig>
    </LazyMotion>
  );
}
export function EditorialImageMotion({
  children,
  pace = 0,
}: {
  children: ReactNode;
  pace?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start end", "end start"],
  });
  const offset = useTransform(scrollYProgress, [0, 1], [pace, -pace]);
  const y = useSpring(offset, { stiffness: 100, damping: 29, mass: 0.35 });
  return (
    <MotionProvider>
      <m.div
        ref={ref}
        className="ed-image-motion"
        style={reduced || !pace ? undefined : { y }}
      >
        {children}
      </m.div>
    </MotionProvider>
  );
}
export function ScrollLinkedSection({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start 85%", "end 48%"],
  });
  return (
    <MotionProvider>
      <div ref={ref} className="v2-scroll-section">
        <m.span
          className="v2-scroll-line"
          aria-hidden="true"
          style={{ scaleY: reduced ? 1 : scrollYProgress }}
        />
        {children}
      </div>
    </MotionProvider>
  );
}
export function BrandMarquee({ name }: { name: string }) {
  const [paused, setPaused] = useState(false);
  return (
    <div className="v2-marquee" data-paused={paused || undefined}>
      <div className="v2-marquee-track" aria-hidden="true">
        <span>
          {name} · {name} ·&nbsp;
        </span>
        <span>
          {name} · {name} ·&nbsp;
        </span>
      </div>
      <p className="sr-only">{name}</p>
      <button type="button" onClick={() => setPaused(!paused)}>
        {paused ? "Play wordmark animation" : "Pause wordmark animation"}
      </button>
    </div>
  );
}
export function StepTransition({
  step,
  direction,
  children,
}: {
  step: number;
  direction: string;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  return (
    <MotionProvider>
      <m.div
        key={step}
        initial={
          reduced ? false : { x: direction === "back" ? -8 : 8, opacity: 0.75 }
        }
        animate={{ x: 0, opacity: 1 }}
        transition={{ duration: 0.17 }}
      >
        {children}
      </m.div>
    </MotionProvider>
  );
}
