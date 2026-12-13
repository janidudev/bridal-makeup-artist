"use client";
// Pure CSS animation; kept out of editorial-motion.tsx so the site shell does not load motion.
import { useState } from "react";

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
