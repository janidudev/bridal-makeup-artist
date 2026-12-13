"use client";

import { Profiler, type ProfilerOnRenderCallback, type ReactNode } from "react";

const onRender: ProfilerOnRenderCallback = (
  id,
  phase,
  actualDuration,
  baseDuration,
  startTime,
  commitTime,
) => {
  window.dispatchEvent(
    new CustomEvent("studio-profile", {
      detail: {
        id,
        phase,
        actualDuration,
        baseDuration,
        startTime,
        commitTime,
      },
    }),
  );
};

export function RenderingProfile({
  id,
  children,
}: {
  id: string;
  children: ReactNode;
}) {
  return process.env.NEXT_PUBLIC_STUDIO_RENDER_PROFILE === "1" ? (
    <Profiler id={id} onRender={onRender}>
      {children}
    </Profiler>
  ) : (
    children
  );
}
