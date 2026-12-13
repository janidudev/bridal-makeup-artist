"use client";
import { useState, type ReactNode } from "react";
import {
  AnimatePresence,
  LazyMotion,
  MotionConfig,
  domAnimation,
  m,
  useReducedMotion,
} from "motion/react";

export function ServicePresentation({
  items,
}: {
  items: {
    id: string;
    name: string;
    price: string;
    description: string;
    details: string;
    image?: ReactNode;
  }[];
}) {
  const [selected, setSelected] = useState(items[0]?.id ?? "");
  const item = items.find((row) => row.id === selected) ?? items[0];
  const reduced = useReducedMotion();
  if (!item) return <p>Ask the studio about services for your wedding.</p>;
  return (
    <div className="v2-service-picker">
      <div
        className="v2-service-options"
        role="group"
        aria-label="Choose a service"
      >
        {items.map((row) => (
          <button
            type="button"
            key={row.id}
            aria-pressed={item.id === row.id}
            onClick={() => setSelected(row.id)}
          >
            <span>{row.name}</span>
            <span>{row.price}</span>
          </button>
        ))}
      </div>
      <LazyMotion features={domAnimation}>
        <MotionConfig reducedMotion="user">
          <div className="v2-service-visual">
            <AnimatePresence initial={false}>
              {item.image && (
                <m.div
                  className="v2-service-image"
                  key={item.id}
                  initial={{ opacity: reduced ? 1 : 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: reduced ? 0 : 0.3 }}
                >
                  {item.image}
                </m.div>
              )}
            </AnimatePresence>
          </div>
        </MotionConfig>
      </LazyMotion>
      <div className="v2-service-copy" aria-live="polite">
        <h3>{item.name}</h3>
        <p>{item.description}</p>
        <p>{item.details}</p>
        <a className="ed-link" href="#enquire">
          Enquire about this service
        </a>
      </div>
    </div>
  );
}
