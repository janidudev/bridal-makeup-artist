"use client";
import Link from "next/link";
import { ArrowRight, Mail, MapPin, Menu, Phone } from "lucide-react";
import { usePathname } from "next/navigation";
import { useState, type CSSProperties, type ReactNode } from "react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/reui/ui/popover";
import { Button } from "@/components/ui/button";
import { Duration, Empty, Loading, Media } from "@/components/shared";
import { servicePrice, type Workspace } from "@/lib/model";
import { useWorkspace } from "@/lib/repository";
const links = [
  { href: "/", label: "Home" },
  { href: "/about", label: "About" },
  { href: "/portfolio", label: "Portfolio" },
  { href: "/services", label: "Services & pricing" },
  { href: "/contact", label: "Contact" },
];
export function PublicShell({ children }: { children: ReactNode }) {
  const { workspace, error } = useWorkspace("public");
  const path = usePathname();
  const [menuPath, setMenuPath] = useState<string>();
  if (!workspace) return <Loading error={error} />;
  const { settings, website } = workspace;
  const nav = links.map((link) => (
    <Link
      key={link.href}
      href={link.href}
      aria-current={path === link.href ? "page" : undefined}
    >
      {link.label}
    </Link>
  ));
  return (
    <div
      className={"public-shell" + (path === "/book" ? " public-booking" : "")}
      style={{ "--accent": settings.accent } as CSSProperties}
    >
      <header className="public-header">
        <Link href="/" className="public-brand flex items-center gap-2">
          {settings.logo && (
            <Media
              src={settings.logo}
              alt=""
              className="h-8 w-8 rounded-lg object-cover"
            />
          )}
          {settings.name}
        </Link>
        <nav aria-label="Studio website">{nav}</nav>
        <div className="public-menu-trigger">
          <Popover
            modal
            open={menuPath === path}
            onOpenChange={(open) => setMenuPath(open ? path : undefined)}
          >
            <PopoverTrigger asChild>
              <Button
                size="icon"
                variant="outline"
                aria-label="Open website menu"
              >
                <Menu aria-hidden="true" />
              </Button>
            </PopoverTrigger>
            <PopoverContent
              align="end"
              aria-label="Studio menu"
              className="public-menu-popup"
            >
              <nav aria-label="Mobile studio website">
                {[...links, { href: "/book", label: "Enquire" }].map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    aria-current={path === link.href ? "page" : undefined}
                    onClick={() => setMenuPath(undefined)}
                  >
                    {link.label}
                  </Link>
                ))}
              </nav>
            </PopoverContent>
          </Popover>
        </div>
        <Button asChild variant={path === "/book" ? "outline" : "default"}>
          <Link href={path === "/book" ? "/services" : "/book"}>
            {path === "/book" ? "View services" : "Enquire"}
            {path !== "/book" && <ArrowRight />}
          </Link>
        </Button>
      </header>
      <main>{children}</main>
      <footer className="public-content public-footer">
        <div>
          <Link href="/">{settings.name}</Link>
          <span className="ml-3">
            {settings.mode === "Mobile"
              ? "Mobile appointments"
              : "Studio appointments"}
          </span>
        </div>
        <nav aria-label="Studio links" className="flex gap-3 flex-wrap">
          {nav}
          {website.instagram && <a href={website.instagram}>Instagram</a>}
          {website.whatsapp && (
            <a href={"https://wa.me/" + website.whatsapp.replace(/\D/g, "")}>
              WhatsApp
            </a>
          )}
        </nav>
        <Link href="/admin">Artist workspace</Link>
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
  const visual = website.portfolio[0];
  if (page === "home")
    return (
      <div className="public-content">
        <section className="public-hero">
          <div>
            <p className="public-eyebrow">Bridal hair & makeup</p>
            <h1>{website.headline}</h1>
            <p>{website.intro}</p>
            <div className="flex gap-2 flex-wrap">
              <Button asChild>
                <Link href="/book">
                  Enquire about your date <ArrowRight />
                </Link>
              </Button>
              <Button variant="outline" asChild>
                <Link href="/portfolio">View portfolio</Link>
              </Button>
            </div>
          </div>
          {visual && <Media src={visual.src} alt={visual.alt} />}
        </section>
        <section className="public-section">
          <h2>Services & pricing</h2>
          <Cards workspace={workspace} />
        </section>
        {website.testimonials.length > 0 && (
          <section className="public-section">
            <h2>From past brides</h2>
            <div className="service-public">
              {website.testimonials.map((item) => (
                <article key={item.id}>
                  <blockquote className="text-base leading-relaxed">
                    “{item.quote}”
                  </blockquote>
                  <p>{item.name}</p>
                </article>
              ))}
            </div>
          </section>
        )}
      </div>
    );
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
              <Link href="/book">
                Enquire <ArrowRight />
              </Link>
            </Button>
          </div>
          {visual && <Media src={visual.src} alt={visual.alt} />}
        </div>
      )}
      {page === "portfolio" && (
        <div className="portfolio-grid mt-6">
          {website.portfolio.length ? (
            website.portfolio.map((item) => (
              <Media key={item.id} src={item.src} alt={item.alt} />
            ))
          ) : (
            <Empty title="Portfolio coming soon" />
          )}
        </div>
      )}
      {page === "services" && (
        <>
          <p className="public-lead">
            Choose individual services or combine them for your bridal party.
          </p>
          <Cards workspace={workspace} />
          <Button className="mt-5" asChild>
            <Link href="/book">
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
            <Link href="/book">
              Submit an enquiry <ArrowRight />
            </Link>
          </Button>
        </div>
      )}
    </div>
  );
}
