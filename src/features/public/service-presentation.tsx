"use client";
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  AnimatePresence,
  m,
  useInView,
  useReducedMotion,
  useScroll,
  useTransform,
} from "motion/react";
import { BridalImage, type BridalPhoto } from "./bridal-assets";
import { MotionProvider, editorialEase } from "./editorial-motion";

type ServiceItem = {
  id: string;
  name: string;
  price: string;
  description: string;
  details: string;
  image?: ReactNode;
};

const FRAME_RATIO = 3 / 2;
const MOBILE_LIMIT = 2;
const DESKTOP_QUERY = "(min-width: 651px)";

/** Starting point: 1–3 services → none, then one photograph per four services. */
export function galleryTarget(services: number) {
  return services < 4 ? 0 : Math.floor(services / 4);
}

const noopSubscribe = () => () => {};
const useHydrated = () =>
  useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );

export function ServicePresentation({
  items,
  gallery = [],
}: {
  items: ServiceItem[];
  gallery?: BridalPhoto[];
}) {
  const [selected, setSelected] = useState(items[0]?.id ?? "");
  const item = items.find((row) => row.id === selected) ?? items[0];
  const listRef = useRef<HTMLDivElement>(null);
  const copyRef = useRef<HTMLDivElement>(null);
  const galleryRef = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState<number>();
  const hasOwnImage = items.some((row) => row.image);
  const target = Math.max(
    galleryTarget(items.length),
    hasOwnImage && items.length < 4 ? 1 : 0,
  );
  // A service's own image only ever replaces the first frame, so the pool sets the limit.
  const available = Math.max(gallery.length, hasOwnImage ? 1 : 0);
  const compact = target > available;
  const count = Math.min(target, available, fit ?? Infinity);

  useEffect(() => {
    const list = listRef.current;
    const copy = copyRef.current;
    const column = galleryRef.current;
    if (!list || !copy || !column) return;
    const desktop = window.matchMedia(DESKTOP_QUERY);
    let tallestCopy = 0;
    let frame = 0;
    const measure = () => {
      frame = 0;
      if (!desktop.matches) return setFit(MOBILE_LIMIT);
      tallestCopy = Math.max(tallestCopy, copy.offsetHeight);
      const style = getComputedStyle(column);
      const gap = parseFloat(style.rowGap) || 0;
      const offset = parseFloat(style.marginTop) || 0;
      // --zigzag-share is the responsive frame width set in editorial.css.
      const share =
        parseFloat(style.getPropertyValue("--zigzag-share")) / 100 || 0.72;
      const height = (column.clientWidth * share) / FRAME_RATIO;
      const room = list.offsetHeight - tallestCopy - offset;
      // A little tolerance keeps the last photograph when it only slightly overhangs.
      setFit(Math.max(0, Math.floor((room + gap) / (height + gap) + 0.2)));
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    // The list, copy and column width never depend on the gallery, so this cannot loop.
    const observer = new ResizeObserver(schedule);
    observer.observe(list);
    observer.observe(copy);
    observer.observe(column);
    desktop.addEventListener("change", schedule);
    schedule();
    return () => {
      observer.disconnect();
      desktop.removeEventListener("change", schedule);
      cancelAnimationFrame(frame);
    };
  }, []);

  if (!item) return <p>Ask the studio about services for your wedding.</p>;
  const frames = Array.from({ length: count }, (_, index) => index);
  return (
    <MotionProvider>
      <div
        className="v2-service-picker"
        data-compact={compact || undefined}
        data-gallery={count}
      >
        <div
          className="v2-service-options"
          role="group"
          aria-label="Choose a service"
          ref={listRef}
        >
          {items.map((row) => (
            <div className="v2-service-row" key={row.id}>
              <button
                type="button"
                aria-pressed={item.id === row.id}
                onClick={() => setSelected(row.id)}
              >
                <span>{row.name}</span>
                <span>{row.price}</span>
              </button>
              {item.id === row.id && (
                <div className="v2-service-inline">
                  <ServiceCopy item={row} heading={false} />
                </div>
              )}
            </div>
          ))}
        </div>
        <div className="v2-service-detail">
          <div className="v2-service-copy" aria-live="polite" ref={copyRef}>
            <AnimatePresence mode="wait" initial={false}>
              <m.div
                key={item.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16 }}
              >
                <ServiceCopy item={item} heading />
              </m.div>
            </AnimatePresence>
          </div>
          <div className="v2-zigzag" ref={galleryRef}>
            {frames.map((index) => {
              const side = index % 2 ? "right" : "left";
              if (index === 0 && hasOwnImage)
                return (
                  <ZigzagFrame side={side} key="service">
                    <AnimatePresence initial={false}>
                      <m.div
                        className="v2-zigzag-swap"
                        key={item.image ? item.id : "pool"}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.18 }}
                      >
                        {item.image ??
                          (gallery[0] && (
                            <BridalImage
                              photo={gallery[0]}
                              sizes={frameSizes}
                            />
                          ))}
                      </m.div>
                    </AnimatePresence>
                  </ZigzagFrame>
                );
              const photo = gallery[index];
              return photo ? (
                <ZigzagFrame side={side} key={photo.src}>
                  <BridalImage photo={photo} sizes={frameSizes} />
                </ZigzagFrame>
              ) : null;
            })}
          </div>
          {count > 0 && (
            <p className="v2-photo-note">Editorial stock photography</p>
          )}
        </div>
      </div>
    </MotionProvider>
  );
}

const frameSizes = "(max-width: 650px) 78vw, (max-width: 980px) 34vw, 30vw";

function ServiceCopy({
  item,
  heading,
}: {
  item: ServiceItem;
  heading: boolean;
}) {
  return (
    <>
      {heading && <h3>{item.name}</h3>}
      <p>{item.description}</p>
      <p className="v2-service-meta">{item.details}</p>
      <a className="ed-link" href="#enquire">
        Enquire about this service
      </a>
    </>
  );
}

function ZigzagFrame({
  side,
  children,
}: {
  side: "left" | "right";
  children: ReactNode;
}) {
  // Observe the static slot: Chrome's IntersectionObserver honours the target's own
  // clip-path, so a fully masked element would never report as visible.
  const ref = useRef<HTMLElement>(null);
  const hydrated = useHydrated();
  const reduced = useReducedMotion();
  const inView = useInView(ref, { once: true, margin: "0px 0px -12% 0px" });
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start end", "end start"],
  });
  const drift = useTransform(scrollYProgress, [0, 1], [12, -12]);
  // Server HTML and no-JS visitors keep the photograph fully visible ("rest").
  const state = !hydrated || reduced ? "rest" : inView ? "shown" : "hidden";
  const enter = side === "left" ? -28 : 28;
  return (
    <figure ref={ref} className="v2-zigzag-frame" data-side={side}>
      <m.div
        className="v2-zigzag-reveal"
        initial={false}
        animate={state}
        variants={{
          rest: { opacity: 1, x: 0, clipPath: "inset(0% 0% 0% 0%)" },
          hidden: {
            opacity: 0,
            x: enter,
            clipPath:
              side === "left" ? "inset(0% 100% 0% 0%)" : "inset(0% 0% 0% 100%)",
            transition: { duration: 0 },
          },
          shown: {
            opacity: 1,
            x: 0,
            clipPath: "inset(0% 0% 0% 0%)",
            transition: {
              duration: 0.6,
              ease: editorialEase,
              opacity: { duration: 0.45 },
            },
          },
        }}
      >
        <m.div
          className="v2-zigzag-media"
          style={reduced ? undefined : { y: drift }}
        >
          {children}
        </m.div>
      </m.div>
    </figure>
  );
}
