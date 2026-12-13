import Link from "next/link";
import { ArrowDown, ArrowUpRight } from "lucide-react";
import { servicePrice, type Workspace } from "@/lib/model";
import { EditorialImageMotion, ScrollLinkedSection } from "./editorial-motion";
import { EditorialSlider, GalleryImage } from "./editorial-interactions";
import { BridalImage, bridalPortfolio, sectionPhotos, type BridalPhoto } from "./bridal-assets";
import { EmbeddedEnquiry } from "./embedded-enquiry";
import { ServicePresentation } from "./service-presentation";

const stages = [
  [
    "Send your enquiry",
    "Tell us where you’ll be getting ready, who needs services and when everyone needs to be ready.",
  ],
  [
    "Review your quote",
    "We’ll review the schedule and send the services, pricing and payment terms for your bridal party.",
  ],
  [
    "Secure your date",
    "The studio will check availability and confirm your booking once any required deposit is recorded.",
  ],
  [
    "Enjoy the morning",
    "We’ll work to your ready-by time so you can get dressed, take photographs and enjoy the morning.",
  ],
];
const serviceImages: Record<string, number> = {
  bridal: 0,
  bride: 5,
  maids: 1,
  family: 6,
  hair: 2,
  trial: 3,
  event: 4,
};
const fixture =
  /^(?:test[\s\d_-]*|testing[\s\d_-]*|placeholder|lorem ipsum|asdf\w*|dummy[\s\d_-]*)$/i;
const usable = (value: string | undefined) =>
  value?.trim() && !fixture.test(value.trim()) ? value.trim() : "";
function EditLink({ href, children }: { href: string; children: string }) {
  return (
    <a className="ed-link" href={href}>
      {children}
      <ArrowUpRight size={17} aria-hidden="true" />
    </a>
  );
}
function EditorialFrame({
  photo,
  className = "",
  sizes = "(max-width: 700px) 90vw, 38vw",
}: {
  photo: BridalPhoto;
  className?: string;
  sizes?: string;
}) {
  return (
    <div className={"v2-frame " + className}>
      <BridalImage photo={photo} sizes={sizes} />
    </div>
  );
}

export function EditorialHome({
  workspace,
  demo = false,
}: {
  workspace: Workspace;
  demo?: boolean;
}) {
  const { settings, website } = workspace;
  const hero = sectionPhotos("hero");
  const portfolio = bridalPortfolio(website.portfolio);
  const servicePhotos = sectionPhotos("services");
  const artistPhotos = sectionPhotos("artist");
  const experience = sectionPhotos("experience");
  const [enquiryImage] = sectionPhotos("enquiry");
  const [finalImage] = sectionPhotos("cta");
  const stock = portfolio.some((photo) => photo.stock);
  const services = workspace.services.filter(
    (service) => service.active && usable(service.name),
  );
  const reviews = website.testimonials.filter(
    (review) => usable(review.name) && usable(review.quote),
  );
  const canTravel = settings.mode !== "Salon";
  const location = settings.mode !== "Mobile" ? usable(settings.address) : "";
  const questions = [
    [
      "When should I enquire?",
      "Send an enquiry as soon as you have a date and an idea of your bridal party size. The form checks the studio’s current booking window.",
    ],
    [
      "How do I check availability?",
      "Select your date, services and location. The form will show possible times where it can calculate them. The artist confirms the date separately.",
    ],
    [
      "Can I book a trial?",
      "Select a bridal trial if it appears in the service list, or ask about a trial in your enquiry.",
    ],
    [
      "Can I book services for my bridal party?",
      "Set a quantity for each service. Include the bride, bridesmaids and family members who will be getting ready with you.",
    ],
    [
      "Do you travel?",
      canTravel
        ? "Share the address where you’ll be getting ready so the studio can review travel and any charges."
        : "The studio currently offers appointments at its own location.",
    ],
    [
      "Is a deposit required?",
      "Your quote will explain any deposit and when payment is due.",
    ],
    [
      "How should I prepare?",
      "Share any skin sensitivities and inspiration with your enquiry. The artist can suggest preparation for your appointment.",
    ],
    [
      "What happens after I enquire?",
      "You’ll receive a reference after submitting. The studio will review your request and contact you using the details you supplied.",
    ],
    [
      "What if my plans change?",
      usable(settings.cancellation) ||
        "Contact the studio if you need to change your plans. Review the cancellation terms included with your quote.",
    ],
  ];
  return (
    <div id="home" className="ed-home editorial-v2">
      <section className="v2-hero" aria-labelledby="editorial-headline">
        <div className="v2-masthead">
          <span>{settings.name}</span>
          <span className="ed-kicker">Bridal hair &amp; makeup artistry</span>
        </div>
        <div className="v2-hero-grid">
          {hero.map((photo, index) => (
            <div className="v2-hero-photo" key={photo.src}>
              <BridalImage
                photo={photo}
                priority={index === 0}
                eager
                sizes="(max-width: 700px) 50vw, 42vw"
              />
            </div>
          ))}
          <div className="v2-hero-copy">
            <p className="ed-kicker">
              {location
                ? "Studio & wedding appointments"
                : "Wedding appointments"}
            </p>
            <h1 id="editorial-headline">
              {usable(website.headline) ||
                "Beauty for the moment you’ll remember."}
            </h1>
            <p>
              {usable(website.intro) ||
                "Bridal hair and makeup shaped around your style, your plans and the people getting ready with you."}
            </p>
            {location && <p className="v2-photo-note">{location}</p>}
            <div className="v2-hero-actions">
              <a className="v2-solid" href="#enquire">
                Check availability <ArrowDown size={16} />
              </a>
              <EditLink href="#portfolio">Explore the portfolio</EditLink>
            </div>
          </div>
        </div>
        {!!hero.length && (
          <p className="v2-photo-note">Stock editorial photography</p>
        )}
      </section>
      <section className="v2-trust" aria-labelledby="studio-details-title">
        <h2 id="studio-details-title">The studio at a glance</h2>
        <dl>
          <div>
            <dt>Appointments</dt>
            <dd>
              {settings.mode === "Hybrid"
                ? "Studio & on-location"
                : canTravel
                  ? "On-location artistry"
                  : "Private studio"}
            </dd>
          </div>
          <div>
            <dt>Planning</dt>
            <dd>Personalised wedding quotes</dd>
          </div>
          <div>
            <dt>Bridal parties</dt>
            <dd>Services for your whole party</dd>
          </div>
        </dl>
      </section>
      <section id="services" className="v2-section v2-services">
        <header className="v2-section-header">
          <p className="ed-kicker">The service menu</p>
          <h2>
            Makeup, hair <em>&amp; the details</em>
          </h2>
          <p>
            Choose individual services or build a wedding enquiry for your
            bridal party.{" "}
            {canTravel &&
              "Include your venue so we can review travel with you."}
          </p>
        </header>
        <ServicePresentation
          items={services.map((service) => {
            const photo = service.image
              ? { src: service.image, alt: "", section: "services" }
              : servicePhotos[serviceImages[service.id] ?? -1];
            return {
              id: service.id,
              name: service.name,
              description: service.description,
              price: servicePrice(service, settings),
              details: service.minutes + " minutes per person",
              image: photo ? (
                <BridalImage
                  photo={photo}
                  sizes="(max-width: 700px) 88vw, 35vw"
                />
              ) : undefined,
            };
          })}
        />
      </section>
      <section id="portfolio" className="v2-section v2-portfolio">
        <header className="v2-section-header">
          <p className="ed-kicker">Beauty in detail</p>
          <h2>
            The <em>portfolio</em>
          </h2>
          {stock && (
            <p>
              Stock images in this gallery are bridal inspiration. Published
              studio images appear first.
            </p>
          )}
        </header>
        <div className="v2-gallery">
          {portfolio.slice(0, 12).map((photo) => (
            <div className="v2-gallery-cell" key={photo.src}>
              <GalleryImage src={photo.src} alt={photo.alt}>
                <EditorialFrame
                  photo={photo}
                  sizes="(max-width: 700px) 44vw, 24vw"
                />
              </GalleryImage>
              {photo.stock && (
                <span className="v2-photo-note">Editorial inspiration</span>
              )}
            </div>
          ))}
        </div>
        <Link className="ed-link" href="/portfolio">
          Open full gallery <ArrowUpRight size={16} />
        </Link>
      </section>
      <section id="about" className="v2-section v2-artist">
        <div className="v2-artist-images">
          {artistPhotos.map((photo, index) => (
            <EditorialImageMotion pace={index === 0 ? 16 : 27} key={photo.src}>
              <EditorialFrame photo={photo} />
            </EditorialImageMotion>
          ))}
          {!!artistPhotos.length && (
            <p className="v2-photo-note">
              Stock imagery illustrating the artistry process
            </p>
          )}
        </div>
        <div>
          <p className="ed-kicker">About the artist</p>
          <h2>
            Meet <em>{usable(settings.artist) || "your artist"}</em>
          </h2>
          <p className="whitespace-pre-line">
            {usable(website.about) ||
              "We talk through your style, how you wear makeup day to day and the details of your wedding. That helps shape a look you’ll feel comfortable wearing throughout the day."}
          </p>
          <p>
            Share any sensitivities, inspiration or preferences in your enquiry
            so the studio can plan a calm, comfortable wedding morning.
          </p>
          {location && <p>{location}</p>}
          <EditLink href="#enquire">Tell us about your wedding</EditLink>
        </div>
      </section>
      <section id="experience" className="v2-section v2-journey">
        <div>
          <p className="ed-kicker">From first hello</p>
          <h2>
            The bridal <em>experience</em>
          </h2>
          <ScrollLinkedSection>
            <ol>
              {stages.map(([title, copy]) => (
                <li key={title}>
                  <h3>{title}</h3>
                  <p>{copy}</p>
                </li>
              ))}
            </ol>
          </ScrollLinkedSection>
        </div>
        <div className="v2-journey-images">
          {experience.map((photo, index) => (
            <EditorialImageMotion pace={[12, 25, 18][index]} key={photo.src}>
              <EditorialFrame photo={photo} />
            </EditorialImageMotion>
          ))}
        </div>
      </section>
      <section id="kind-words" className="v2-section v2-testimonials">
        <p className="ed-kicker">Kind words</p>
        <h2>
          From the <em>wedding morning</em>
        </h2>
        {reviews.length ? (
          <>
            <p>
              {demo
                ? "Fictional reviews in this demo"
                : "Reviews published by the studio"}
            </p>
            <EditorialSlider label="client review">
              {reviews.map((review) => (
                <figure key={review.id}>
                  <blockquote>“{review.quote}”</blockquote>
                  <figcaption>{review.name}</figcaption>
                </figure>
              ))}
            </EditorialSlider>
          </>
        ) : (
          <p>The studio hasn’t published client reviews yet.</p>
        )}
      </section>
      <section
        id="enquire"
        className="v2-section v2-enquire"
        aria-label="Enquiry engine"
      >
        <div className="v2-enquire-intro">
          <header className="v2-section-header">
            <p className="ed-kicker">Your wedding plans</p>
            <h2>Your beautiful <em>beginning</em></h2>
            <p>Tell us about your day, from when you need to be ready to who’s getting ready with you.</p>
          </header>
          {enquiryImage && (
            <EditorialFrame className="v2-enquiry-photo" photo={enquiryImage}
              sizes="(max-width: 900px) 90vw, 33vw" />
          )}
        </div>
        <EmbeddedEnquiry />
      </section>
      <section id="faq" className="v2-section ed-faq">
        <p className="ed-kicker">Good to know</p>
        <h2>
          Frequently asked <em>questions</em>
        </h2>
        {questions.map(([question, answer]) => (
          <details key={question}>
            <summary>
              {question}
              <span aria-hidden="true">+</span>
            </summary>
            <p>{answer}</p>
          </details>
        ))}
      </section>
      <section className="v2-final" aria-label="Start your enquiry">
        {finalImage && (
          <EditorialImageMotion pace={22}>
            <BridalImage photo={finalImage} sizes="100vw" />
          </EditorialImageMotion>
        )}
        <div className="v2-final-copy">
          <p className="ed-kicker">Your wedding morning starts here</p>
          <h2>
            Make time for <em>the moments</em>
          </h2>
          <p>
            Tell us what you’re planning and who will be getting ready with you.
          </p>
          <EditLink href="#enquire">Start your enquiry</EditLink>
        </div>
      </section>
    </div>
  );
}
