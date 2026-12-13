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
  useEffect(() => {
    const section = target.current?.closest<HTMLElement>("#enquire");
    const header = section
      ?.closest(".public-shell")
      ?.querySelector<HTMLElement>(".public-header");
    if (!section || !header) return;
    const fits = window.matchMedia("(min-height: 650px)");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const syncHeader = () =>
      section.style.setProperty("--enquiry-header-height", header.offsetHeight + "px");
    const headerSize = new ResizeObserver(syncHeader);
    headerSize.observe(header);
    syncHeader();

    let visited = false;
    let settling = false;
    let frame = 0;
    let releaseTimer = 0;
    let touchTimer = 0;
    let lastWheel = -Infinity;
    let landedAt = -Infinity;
    let touching = false;
    let touchPending = false;
    let lastScroll = window.scrollY;

    function release() {
      settling = false;
      touchPending = false;
      window.cancelAnimationFrame(frame);
      window.clearTimeout(releaseTimer);
      window.clearTimeout(touchTimer);
    }

    function land(gap: number) {
      visited = true;
      settling = true;
      touchPending = false;
      const from = window.scrollY;
      const now = performance.now();
      const duration = Math.min(320, Math.max(180, Math.abs(gap) * 0.7));
      landedAt = now + duration;

      function glide(time: number) {
        const progress = Math.max(0, Math.min(1, (time - now) / duration));
        const eased = progress * progress * (3 - 2 * progress);
        window.scrollTo({ top: from + gap * eased, behavior: "instant" });
        if (progress < 1) frame = window.requestAnimationFrame(glide);
      }

      frame = window.requestAnimationFrame(glide);
      releaseTimer = window.setTimeout(release, duration + 210);
    }

    function canLand() {
      return Boolean(section && !visited && fits.matches && !reducedMotion.matches &&
        !section.contains(document.activeElement));
    }

    function onWheel(event: WheelEvent) {
      if (!section || !header || event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
      const now = performance.now();
      const fresh = now - lastWheel > 115;
      lastWheel = now;
      if (settling) {
        if (event.deltaY < 0 || (fresh && now >= landedAt) || !event.cancelable) release();
        else event.preventDefault();
        return;
      }
      if (!canLand() || !event.cancelable || event.deltaY <= 0) return;
      const viewport = window.innerHeight - header.offsetHeight;
      const gap = section.getBoundingClientRect().top - header.offsetHeight;
      const distance = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? viewport : 1);
      const approach = viewport * 0.48;
      // Own this wheel movement before the browser can scroll past the landing.
      if (gap > 8 && gap <= viewport && gap - distance <= approach) {
        event.preventDefault();
        land(gap);
      }
    }

    function settleTouch() {
      window.clearTimeout(touchTimer);
      if (!touchPending || touching || !canLand()) return;
      touchTimer = window.setTimeout(() => {
        if (!section || !header || !canLand()) return;
        const viewport = window.innerHeight - header.offsetHeight;
        const gap = section.getBoundingClientRect().top - header.offsetHeight;
        if (gap > 8 && gap <= viewport * 0.48) land(gap);
        else touchPending = false;
      }, 95);
    }

    function onTouchStart() {
      release();
      touching = true;
    }

    function onTouchEnd(event: TouchEvent) {
      if (event.touches.length) return;
      touching = false;
      if (event.type === "touchcancel") touchPending = false;
      settleTouch();
    }

    function onScroll() {
      if (!section || !header) return;
      const previous = lastScroll;
      lastScroll = window.scrollY;
      if (settling) return;
      if (touching && lastScroll > previous) touchPending = true;
      if (touchPending && !touching) settleTouch();
      const bounds = section.getBoundingClientRect();
      if (bounds.bottom <= header.offsetHeight || bounds.top >= window.innerHeight) visited = false;
    }

    const nearby = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting)
        window.addEventListener("wheel", onWheel, { passive: false, capture: true });
      else
        window.removeEventListener("wheel", onWheel, true);
    }, { rootMargin: "30% 0px" });
    nearby.observe(section);
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    window.addEventListener("touchcancel", onTouchEnd, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("keydown", release);
    window.addEventListener("pointerdown", release);
    reducedMotion.addEventListener("change", release);
    return () => {
      release();
      nearby.disconnect();
      headerSize.disconnect();
      section.style.removeProperty("--enquiry-header-height");
      window.removeEventListener("wheel", onWheel, true);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchend", onTouchEnd);
      window.removeEventListener("touchcancel", onTouchEnd);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("keydown", release);
      window.removeEventListener("pointerdown", release);
      reducedMotion.removeEventListener("change", release);
    };
  }, []);
  return (
    <div className="v2-booking" ref={target}>
      {ready ? (
        <Wizard embedded />
      ) : (
        <Button onClick={() => setReady(true)}>Open enquiry form</Button>
      )}
    </div>
  );
}
