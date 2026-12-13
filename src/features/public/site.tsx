"use client";
import Link from "next/link";
import { BridalImage, bridalPortfolio, sectionPhotos } from "./bridal-assets";
import { GalleryImage } from "./gallery-image";
import { editorialLinks } from "./editorial-navigation";
import { editorialFonts } from "./editorial-fonts";
import { publicSeed } from "./editorial-demo-data";
import { ArrowRight, ArrowUp, Mail, MapPin, Menu, Phone, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Dialog } from "radix-ui";
import { BrandMarquee } from "./brand-marquee";
import { Button } from "@/components/ui/button";
import { Duration, Loading, Media } from "@/components/display";
import { servicePrice, type Workspace } from "@/lib/model";
import { useStudioMode } from "@/lib/query-provider";
import { useWorkspace } from "@/lib/repository";
const links = editorialLinks.map(([label, id]) => ({ label, href: "/#" + id }));
export function PublicShell({ children }: { children: ReactNode }) {
  const { workspace: saved, error } = useWorkspace("public");
  const mode = useStudioMode();
  const workspace = saved ?? (mode === "demo" ? publicSeed : undefined);
  const path = usePathname();
  const [menuPath, setMenuPath] = useState<string>();
  const brand = useRef<HTMLAnchorElement>(null);
  if (!workspace) return <Loading error={error} />;
  const { settings, website } = workspace;
  const visibleLinks = links;
  const nav = visibleLinks
    .filter((link) => link.label !== "Enquire")
    .map((link) => (
      <Link
        key={link.href}
        href={link.href}
        aria-current={
          path === link.href || (path === "/" && link.href === "/#home")
            ? "page"
            : undefined
        }
      >
        {link.label}
      </Link>
    ));
  return (
    <div
      id="studio-top"
      className={
        "public-shell editorial-shell" +
        (path === "/book" ? " public-booking" : "")
      }
      style={{ "--accent": settings.accent } as CSSProperties}
    >
      <header className="public-header">
        <nav aria-label="Explore the studio">{nav.slice(0, 4)}</nav>
        <Link href="/" ref={brand} className="public-brand flex items-center gap-2">
          {settings.logo && (
            <Media
              src={settings.logo}
              alt=""
              className="h-8 w-8 rounded-lg object-cover"
            />
          )}
          {settings.name}
        </Link>
        <nav aria-label="Services and enquiries" className="ed-nav-right">
          {nav.slice(4)}
          <Link href="/#enquire">Enquire</Link>
        </nav>
        <div className="public-menu-trigger">
          <Dialog.Root
            open={menuPath === path}
            onOpenChange={(open) => setMenuPath(open ? path : undefined)}
          >
            <Dialog.Trigger asChild>
              <Button
                size="icon"
                variant="outline"
                aria-label="Open website menu"
              >
                <Menu aria-hidden="true" />
              </Button>
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Overlay className="v2-menu-overlay" />
              <Dialog.Content
                className={"v2-menu " + editorialFonts}
                aria-describedby={undefined}
              >
                <Dialog.Title className="sr-only">Studio menu</Dialog.Title>
                <div className="v2-menu-title">
                  <span>{settings.name}</span>
                  <Dialog.Close asChild>
                    <Button
                      variant="outline"
                      size="icon"
                      aria-label="Close menu"
                    >
                      <X size={18} />
                    </Button>
                  </Dialog.Close>
                </div>
                <nav aria-label="Mobile studio website">
                  {[
                    ...visibleLinks.filter((link) => link.label !== "Enquire"),
                    { href: "/#enquire", label: "Enquire" },
                  ].map((link) => (
                    <Link
                      key={link.href}
                      href={link.href}
                      aria-current={
                        path === link.href ||
                        (path === "/" && link.href === "/#home")
                          ? "page"
                          : undefined
                      }
                      onClick={() => setMenuPath(undefined)}
                    >
                      {link.label}
                    </Link>
                  ))}
                </nav>
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
        </div>
        <Button asChild variant={path === "/book" ? "outline" : "default"}>
          <Link href={path === "/book" ? "/#services" : "/#enquire"}>
            {path === "/book" ? "View services" : "Enquire"}
            {path !== "/book" && <ArrowRight />}
          </Link>
        </Button>
      </header>
      <main>{children}</main>
      <footer className="ed-footer">
        <BrandMarquee name={settings.name} />
        {sectionPhotos("footer").length > 0 && (
          <div className="ed-footer-photos">
            {sectionPhotos("footer").map((photo) => (
              <div className="v2-footer-photo" key={photo.src}>
                <BridalImage
                  photo={{ ...photo, alt: "" }}
                  sizes="(max-width: 700px) 25vw, 160px"
                />
              </div>
            ))}
          </div>
        )}
        <div className="ed-footer-info">
          <nav aria-label="Studio links">
            {nav}
            <Link href="/#enquire">Enquire</Link>
          </nav>
          <div className="stack">
            {settings.email && (
              <a href={"mailto:" + settings.email}>{settings.email}</a>
            )}
            {settings.mode !== "Mobile" && settings.address && (
              <span>{settings.address}</span>
            )}
            {website.instagram && <a href={website.instagram}>Instagram</a>}
            {website.whatsapp && (
              <a href={"https://wa.me/" + website.whatsapp.replace(/\D/g, "")}>
                WhatsApp
              </a>
            )}
          </div>
          <div className="stack">
            <details id="enquiry-privacy">
              <summary>Enquiry privacy</summary>
              <p>
                We use your contact, appointment and any inspiration details you
                submit to respond to your enquiry and arrange your booking.
              </p>
            </details>
            {settings.policy && (
              <details id="enquiry-terms">
                <summary>Booking policy</summary>
                <p>{settings.policy}</p>
              </details>
            )}
            {settings.cancellation && (
              <details>
                <summary>Cancellation policy</summary>
                <p>{settings.cancellation}</p>
              </details>
            )}
            <Link href="/admin">Artist workspace</Link>
            <a className="ed-back-to-top" href="#studio-top" onClick={(event) => {
              if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
              event.preventDefault();
              brand.current?.focus({ preventScroll: true });
              const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
              window.scrollTo({ top: 0, behavior: reduce ? "instant" : "smooth" });
            }}>
              Back to top <ArrowUp size={16} aria-hidden="true" />
            </a>
          </div>
        </div>
        <p className="v2-footer-legal">
          © {settings.name} · Stock images are used for illustration. Enquiry
          details are used to respond to booking requests.
        </p>
      </footer>
    </div>
  );
}
function Cards({ workspace }: { workspace: Workspace }) {
  return (
    <div className="service-public">
      {workspace.services
        .filter((service) => service.active)
        .map((service) => (
          <article key={service.id}>
            {service.image && (
              <Media
                src={service.image}
                alt=""
                className="w-full max-h-32 rounded object-cover mb-3"
              />
            )}
            <h3>{service.name}</h3>
            <p>{service.description}</p>
            <div className="flex justify-between gap-2 text-xs">
              <span>{servicePrice(service, workspace.settings)}</span>
              <span className="muted">
                <Duration value={service.minutes} />
              </span>
            </div>
          </article>
        ))}
    </div>
  );
}
export function SitePage({ page }: { page: string }) {
  const { workspace, error } = useWorkspace("public");
  if (!workspace) return <Loading error={error} />;
  const { settings, website } = workspace;
  const [visual] = sectionPhotos("artist");
  const titles: Record<string, string> = {
    about: "About the studio",
    portfolio: "Bridal portfolio",
    services: "Services & pricing",
    contact: "Get in touch",
  };
  return (
    <div className="public-content public-page">
      <h1 className="public-title">{titles[page]}</h1>
      {page === "about" && (
        <div className="public-hero !min-h-0 !pt-0">
          <div>
            <p className="public-lead whitespace-pre-line">{website.about}</p>
            <Button asChild>
              <Link href="/#enquire">
                Enquire <ArrowRight />
              </Link>
            </Button>
          </div>
          <figure>
            <div className="relative aspect-[4/5] overflow-hidden [&_img]:object-cover">
              <BridalImage photo={visual} sizes="(max-width: 700px) 90vw, 44vw" />
            </div>
            <figcaption className="v2-photo-note">Stock imagery illustrating the artistry process</figcaption>
          </figure>
        </div>
      )}
      {page === "portfolio" && (
        <>
          <p className="public-lead">
            Published studio images appear first. Stock images are marked as editorial inspiration.
          </p>
          <div className="v2-gallery mt-6">
            {bridalPortfolio(website.portfolio).map((photo) => (
              <div className="v2-gallery-cell" key={photo.src}>
                <GalleryImage src={photo.src} alt={photo.alt}>
                  <div className="relative aspect-[4/5] [&_img]:object-cover">
                    <BridalImage photo={photo} sizes="(max-width: 700px) 44vw, 24vw" />
                  </div>
                </GalleryImage>
                {photo.stock && <span className="v2-photo-note">Editorial inspiration</span>}
              </div>
            ))}
          </div>
        </>
      )}
      {page === "services" && (
        <>
          <p className="public-lead">
            Choose individual services or combine them for your bridal party.
          </p>
          <Cards workspace={workspace} />
          <Button className="mt-5" asChild>
            <Link href="/#enquire">
              Start an enquiry <ArrowRight />
            </Link>
          </Button>
        </>
      )}
      {page === "contact" && (
        <div className="stack max-w-md mt-6">
          <a
            className="flex gap-2 items-center"
            href={"mailto:" + settings.email}
          >
            <Mail size={17} />
            {settings.email}
          </a>
          <a
            className="flex gap-2 items-center"
            href={"tel:" + settings.phone.replace(/\s/g, "")}
          >
            <Phone size={17} />
            {settings.phone}
          </a>
          {settings.mode !== "Mobile" && (
            <p className="flex gap-2 items-center">
              <MapPin size={17} />
              {settings.address}
            </p>
          )}
          {website.whatsapp && (
            <a
              className="underline"
              href={"https://wa.me/" + website.whatsapp.replace(/\D/g, "")}
            >
              Message on WhatsApp
            </a>
          )}
          <Button className="justify-self-start" asChild>
            <Link href="/#enquire">
              Submit an enquiry <ArrowRight />
            </Link>
          </Button>
        </div>
      )}
    </div>
  );
}
