"use client";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
const Wizard = dynamic(
  () => import("./booking").then((module) => module.BookingWizard),
  {
    loading: () => <p role="status">Loading the enquiry form…</p>,
  },
);
export function EmbeddedEnquiry() {
  const target = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const element = target.current;
    if (!element) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setReady(true);
          observer.disconnect();
        }
      },
      { rootMargin: "500px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return (
    <div className="v2-booking" ref={target}>
      {ready ? (
        <Wizard />
      ) : (
        <Button onClick={() => setReady(true)}>Open enquiry form</Button>
      )}
    </div>
  );
}
