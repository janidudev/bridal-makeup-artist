"use client";
import { useState, type ChangeEventHandler } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUp,
  ExternalLink,
  ImagePlus,
  Plus,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  Badge,
  Empty,
  ErrorText,
  Field,
  Input,
  Media,
  PageHeader,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { useSaveConfiguration } from "./server-state";

const currencies = [
  ["LKR", "Sri Lankan rupee"],
  ["AUD", "Australian dollar"],
  ["USD", "US dollar"],
  ["GBP", "British pound"],
  ["EUR", "Euro"],
  ["INR", "Indian rupee"],
  ["AED", "UAE dirham"],
  ["SGD", "Singapore dollar"],
  ["MYR", "Malaysian ringgit"],
  ["NZD", "New Zealand dollar"],
  ["CAD", "Canadian dollar"],
  ["QAR", "Qatari riyal"],
  ["SAR", "Saudi riyal"],
  ["MVR", "Maldivian rufiyaa"],
] as const;
import { readPhoto } from "@/lib/commands";
import {
  uid,
  type Block,
  type Period,
  type Settings,
  type Workspace,
} from "@/lib/model";
import { commit } from "@/lib/repository";
import { notificationFeed } from "@/lib/notices";
import { useNow } from "@/lib/use-now";
import { dateLabel, dayOf, timeLabel } from "@/lib/time";
import { BlockEditor } from "./block-editor";

type NumberKey = {
  [K in keyof Settings]-?: Settings[K] extends number ? K : never;
}[keyof Settings];
const days = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
const settingsTitles = {
  settings: "Settings",
  availability: "Availability",
};
const descriptions = {
  settings: "Business profile, regional preferences and booking policies.",
  availability: "Set working hours, date exceptions and booking rules.",
};
const bookingNumbers: {
  key: NumberKey;
  label: string;
  min: number;
  max: number;
}[] = [
  {
    key: "interval",
    label: "Appointment interval (minutes)",
    min: 5,
    max: 120,
  },
  {
    key: "holdMinutes",
    label: "Temporary hold duration (minutes)",
    min: 5,
    max: 1440,
  },
  {
    key: "noticeHours",
    label: "How much notice you need (hours)",
    min: 0,
    max: 720,
  },
  {
    key: "horizonDays",
    label: "How far ahead customers can book (days)",
    min: 1,
    max: 730,
  },
  {
    key: "bufferBefore",
    label: "Before-appointment buffer (minutes)",
    min: 0,
    max: 180,
  },
  {
    key: "bufferAfter",
    label: "After-appointment buffer (minutes)",
    min: 0,
    max: 180,
  },
];
const travelNumbers: {
  key: NumberKey;
  label: string;
  min: number;
  max: number;
  money?: boolean;
}[] = [
  {
    key: "travel",
    label: "Usual travel time (minutes)",
    min: 0,
    max: 600,
  },
  { key: "traffic", label: "Extra travel time (minutes)", min: 0, max: 240 },
  { key: "setup", label: "Preparation time (minutes)", min: 0, max: 240 },
  { key: "packing", label: "Packing time (minutes)", min: 0, max: 240 },
  { key: "maxDistance", label: "Maximum distance (km)", min: 0, max: 2000 },
  {
    key: "travelFee",
    label: "Standard travel fee",
    min: 0,
    max: 10000000,
    money: true,
  },
  {
    key: "perKm",
    label: "Additional charge per km",
    min: 0,
    max: 100000,
    money: true,
  },
];
function PeriodRows({
  periods,
  onChange,
  inline = false,
}: {
  periods: Period[];
  onChange: (periods: Period[]) => void;
  inline?: boolean;
}) {
  return (
    <div className={inline ? "working-hours-period-list" : "stack"}>
      {periods.map((period, index) => (
        <div
          key={index}
          style={
            inline
              ? ({
                  "--working-hours-row": index + 1,
                } as import("react").CSSProperties)
              : undefined
          }
          className={inline ? "working-hours-period" : "flex items-end gap-2"}
        >
          <Field label="Start">
            <Input
              type="time"
              value={period.start}
              onChange={(e) =>
                onChange(
                  periods.map((value, i) =>
                    i === index ? { ...value, start: e.target.value } : value,
                  ),
                )
              }
            />
          </Field>
          <Field label="Finish">
            <Input
              type="time"
              value={period.end}
              onChange={(e) =>
                onChange(
                  periods.map((value, i) =>
                    i === index ? { ...value, end: e.target.value } : value,
                  ),
                )
              }
            />
          </Field>
          <Button
            variant="ghost"
            size="icon"
            aria-label={"Remove period " + (index + 1)}
            onClick={() => onChange(periods.filter((_, i) => i !== index))}
          >
            <Trash2 />
          </Button>
        </div>
      ))}
      <Button
        variant="outline"
        size="sm"
        className={
          inline
            ? periods.length
              ? "working-hours-add working-hours-add-after"
              : "working-hours-add"
            : "justify-self-start"
        }
        onClick={() => onChange([...periods, { start: "09:00", end: "17:00" }])}
      >
        <Plus /> {periods.length ? "Add working hours" : "Set working hours"}
      </Button>
    </div>
  );
}
function validatePeriods(periods: Period[]) {
  if (
    periods.some(
      (row) =>
        !/^\d{2}:\d{2}$/.test(row.start) ||
        !/^\d{2}:\d{2}$/.test(row.end) ||
        row.start === row.end,
    )
  )
    throw new Error(
      "Working periods need different valid start and finish times.",
    );
  const sorted = [...periods].sort((a, b) => a.start.localeCompare(b.start));
  if (
    sorted.some(
      (row, index) =>
        index > 0 &&
        (sorted[index - 1].end <= sorted[index - 1].start ||
          row.start < sorted[index - 1].end),
    )
  )
    throw new Error("Working periods on the same day must not overlap.");
  return sorted;
}
export function SettingsPage({
  workspace,
  page,
  revision,
}: {
  workspace: Pick<Workspace, "settings" | "blocks">;
  page: keyof typeof settingsTitles;
  revision?: number;
}) {
  const configuration = useSaveConfiguration(page);
  const [version, setVersion] = useState(revision);
  const params = useSearchParams();
  const [section, setSection] = useState(
    params.get("tab") === "travel" ? "Travel preferences" : "Working hours",
  );
  const [draft, setDraft] = useState(() => structuredClone(workspace.settings));
  const [exception, setException] = useState("");
  const [block, setBlock] = useState<Partial<Block>>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const change = (values: Partial<Settings>) =>
    setDraft((current) => ({ ...current, ...values }));
  async function save() {
    setBusy(true);
    setError("");
    try {
      if (page === "settings") {
        if (
          !draft.name.trim() ||
          !draft.artist.trim() ||
          !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email)
        )
          throw new Error(
            "Enter the business name, artist name and a valid email.",
          );
        try {
          new Intl.DateTimeFormat(draft.locale, { timeZone: draft.timezone });
          new Intl.NumberFormat(draft.locale, {
            style: "currency",
            currency: draft.currency,
          });
        } catch {
          throw new Error(
            "Use a valid region, Time zone and three-letter currency code.",
          );
        }
      }
      const numbers =
        page === "availability" ? [...bookingNumbers, ...travelNumbers] : [];
      for (const { key, label, min, max } of numbers)
        if (
          !Number.isInteger(draft[key]) ||
          draft[key] < min ||
          draft[key] > max
        )
          throw new Error(label + " is outside the allowed range.");
      const changes = (() => {
        if (page === "availability") {
          const weeks = draft.weeks.map(validatePeriods);
          const exceptions = Object.fromEntries(
            Object.entries(draft.exceptions).map(([day, periods]) => [
              day,
              validatePeriods(periods),
            ]),
          );
          return {
            ...Object.fromEntries(
              numbers.map((row) => [row.key, draft[row.key]]),
            ),
            weeks,
            exceptions,
            earlyBridal: draft.earlyBridal,
            mode: draft.mode,
            areas: draft.areas,
            departure: draft.departure,
          };
        }
        const keys = [
          "name",
          "artist",
          "email",
          "phone",
          "address",
          "timezone",
          "currency",
          "locale",
          "timeFormat",
          "dateFormat",
          "notify",
        ] as const;
        return Object.fromEntries(keys.map((key) => [key, draft[key]]));
      })();
      if (version === undefined) {
        await commit((latest) => {
          Object.assign(latest.settings, changes);
        });
      } else {
        const saved = await configuration.mutateAsync({
          page,
          revision: version,
          settings: changes,
        });
        setVersion(saved.revision);
      }
      toast.success("Settings saved");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Settings could not be saved.",
      );
    } finally {
      setBusy(false);
    }
  }
  const numberFields = (rows: typeof travelNumbers) => (
    <div className="form-grid">
      {rows.map(({ key, label, min, max, money }) => (
        <Field label={label} key={key}>
          <Input
            type="number"
            min={min / (money ? 100 : 1)}
            max={max / (money ? 100 : 1)}
            step={money ? 0.01 : 1}
            value={draft[key] / (money ? 100 : 1)}
            onChange={(e) =>
              change({
                [key]: Math.round(Number(e.target.value) * (money ? 100 : 1)),
              })
            }
          />
        </Field>
      ))}
    </div>
  );
  return (
    <>
      <PageHeader title={settingsTitles[page]} description={descriptions[page]}>
        {page === "availability" && (
          <Button variant="outline" onClick={() => setBlock({})}>
            Block time
          </Button>
        )}
        <Button disabled={busy} onClick={save}>
          Save settings
        </Button>
      </PageHeader>
      <ErrorText>{error}</ErrorText>
      {page === "availability" && (
        <SettingsSections
          labels={[
            "Working hours",
            "Days off",
            "Travel preferences",
            "Advanced booking rules",
          ]}
          selected={section}
          onChange={setSection}
        />
      )}
      <div className="surface mt-3">
        {page === "settings" && (
          <>
            <section className="form-section">
              <h2>Business and artist profile</h2>
              <div className="form-grid">
                {(
                  [
                    { key: "name", label: "Business name" },
                    { key: "artist", label: "Artist name" },
                    { key: "email", label: "Contact email" },
                    { key: "phone", label: "Contact phone" },
                    { key: "address", label: "Salon address" },
                  ] as const
                ).map(({ key, label }) => (
                  <Field label={label} key={key}>
                    <Input
                      type={
                        key === "email"
                          ? "email"
                          : key === "phone"
                            ? "tel"
                            : "text"
                      }
                      value={draft[key]}
                      onChange={(e) => change({ [key]: e.target.value })}
                    />
                  </Field>
                ))}
              </div>
            </section>
            <details className="form-section studio-disclosure">
              <summary>Regional settings</summary>
              <div className="form-grid">
                {(
                  [
                    { key: "timezone", label: "Time zone" },
                    { key: "locale", label: "Language and region" },
                  ] as const
                ).map(({ key, label }) => (
                  <Field label={label} key={key}>
                    <Input
                      value={draft[key]}
                      onChange={(e) => change({ [key]: e.target.value })}
                    />
                  </Field>
                ))}
                <Field
                  label="Currency"
                  hint="Changing the currency does not convert prices. Update service prices afterwards."
                >
                  <select
                    value={draft.currency}
                    onChange={(e) => change({ currency: e.target.value })}
                  >
                    {(currencies.some(([code]) => code === draft.currency)
                      ? currencies
                      : [[draft.currency, draft.currency] as const, ...currencies]
                    ).map(([code, name]) => (
                      <option value={code} key={code}>
                        {code} · {name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Time format">
                  <select
                    value={draft.timeFormat}
                    onChange={(e) =>
                      change({
                        timeFormat: e.target.value as Settings["timeFormat"],
                      })
                    }
                  >
                    <option value="12h">12-hour</option>
                    <option value="24h">24-hour</option>
                  </select>
                </Field>
                <Field label="Date format">
                  <select
                    value={draft.dateFormat}
                    onChange={(e) =>
                      change({
                        dateFormat: e.target.value as Settings["dateFormat"],
                      })
                    }
                  >
                    <option>Short</option>
                    <option>Long</option>
                  </select>
                </Field>
              </div>
            </details>
            <section className="form-section">
              <h2>Notifications</h2>
              <div className="stack">
                <label className="check">
                  <input
                    type="checkbox"
                    checked={draft.notify}
                    onChange={(e) => change({ notify: e.target.checked })}
                  />
                  Create in-app notifications for booking activity
                </label>
              </div>
            </section>
            <section className="form-section">
              <h2>Account and security</h2>
              <Button asChild variant="outline">
                <Link href="/login">Account sign-in and password</Link>
              </Button>
            </section>
          </>
        )}
        {page === "availability" && section === "Travel preferences" && (
          <section className="form-section stack">
            <h2>Travel preferences</h2>
            <Field label="Where do you provide services?">
              <select
                value={draft.mode}
                onChange={(event) =>
                  change({ mode: event.target.value as Settings["mode"] })
                }
              >
                <option value="Salon">At my studio</option>
                <option value="Mobile">I travel to customers</option>
                <option value="Hybrid">Both</option>
              </select>
            </Field>
            {draft.mode !== "Salon" && (
              <>
                {numberFields(
                  travelNumbers.filter(
                    ({ key }) => key === "travel" || key === "travelFee",
                  ),
                )}
                <Field
                  label="Areas you travel to"
                  hint="Separate suburbs or postcodes with commas."
                >
                  <textarea
                    value={draft.areas}
                    onChange={(event) => change({ areas: event.target.value })}
                  />
                </Field>
                <p className="muted small">
                  Preparation and packing add {draft.setup + draft.packing}{" "}
                  minutes to a mobile booking.
                </p>
                <details className="studio-disclosure">
                  <summary>Advanced travel preferences</summary>
                  {numberFields(
                    travelNumbers.filter(
                      ({ key }) => key !== "travel" && key !== "travelFee",
                    ),
                  )}
                  <Field label="Private departure address">
                    <Input
                      value={draft.departure}
                      onChange={(event) =>
                        change({ departure: event.target.value })
                      }
                    />
                  </Field>
                </details>
              </>
            )}
          </section>
        )}
        {page === "availability" && (
          <>
            {section === "Advanced booking rules" && (
              <section className="form-section">
                <h2>Advanced booking rules</h2>
                {numberFields(bookingNumbers)}
                <div className="mt-3 max-w-48">
                  <Field label="Earliest bridal start">
                    <Input
                      type="time"
                      value={draft.earlyBridal}
                      onChange={(e) => change({ earlyBridal: e.target.value })}
                    />
                  </Field>
                </div>
              </section>
            )}
            {section === "Working hours" && (
              <section className="form-section">
                <h2 id="weekly-working-hours-title">Weekly working hours</h2>
                <div
                  className="working-hours-editor"
                  role="region"
                  aria-labelledby="weekly-working-hours-title"
                  tabIndex={0}
                >
                  <div className="grid min-w-0">
                    {[1, 2, 3, 4, 5, 6, 0].map((index) => (
                      <div
                        key={index}
                        className="working-hours-day border-b border-border py-2 last:border-0"
                      >
                        <strong className="flex min-h-[45px] items-center gap-2 self-start whitespace-nowrap">
                          {days[index]}
                          {!draft.weeks[index].length && (
                            <small className="muted font-normal">Day off</small>
                          )}
                        </strong>
                        <PeriodRows
                          inline
                          periods={draft.weeks[index]}
                          onChange={(periods) =>
                            change({
                              weeks: draft.weeks.map((row, i) =>
                                i === index ? periods : row,
                              ),
                            })
                          }
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            )}
            {section === "Days off" && (
              <section className="form-section">
                <h2>Days off and special hours</h2>
                <div className="flex gap-2 mb-3">
                  <Input
                    type="date"
                    aria-label="Exception date"
                    className="!w-auto"
                    value={exception}
                    onChange={(e) => setException(e.target.value)}
                  />
                  <Button
                    variant="outline"
                    disabled={
                      !exception || Object.hasOwn(draft.exceptions, exception)
                    }
                    onClick={() =>
                      change({
                        exceptions: { ...draft.exceptions, [exception]: [] },
                      })
                    }
                  >
                    <Plus /> Add date
                  </Button>
                </div>
                <div className="stack">
                  {Object.entries(draft.exceptions)
                    .sort(([a], [b]) => a.localeCompare(b))
                    .map(([day, periods]) => (
                      <div className="surface p-3" key={day}>
                        <div className="flex justify-between items-center mb-2">
                          <strong>{dateLabel(day, draft)}</strong>
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={"Remove exception " + day}
                            onClick={() =>
                              change({
                                exceptions: Object.fromEntries(
                                  Object.entries(draft.exceptions).filter(
                                    ([key]) => key !== day,
                                  ),
                                ),
                              })
                            }
                          >
                            <Trash2 />
                          </Button>
                        </div>
                        {!periods.length && (
                          <p className="muted small mb-2">Closed all day</p>
                        )}
                        <PeriodRows
                          periods={periods}
                          onChange={(value) =>
                            change({
                              exceptions: { ...draft.exceptions, [day]: value },
                            })
                          }
                        />
                      </div>
                    ))}
                </div>
              </section>
            )}
            {section === "Days off" && (
              <section className="form-section">
                <h2>Unavailable time</h2>
                {workspace.blocks.length ? (
                  <div className="stack">
                    {[...workspace.blocks]
                      .sort((a, b) => a.start.localeCompare(b.start))
                      .map((row) => (
                        <div key={row.id} className="flex items-center gap-3">
                          <div className="flex-1">
                            <strong>{row.label}</strong>
                            <p className="muted small">
                              {dateLabel(
                                dayOf(row.start, draft.timezone),
                                draft,
                              )}{" "}
                              · {timeLabel(row.start, draft)} to{" "}
                              {timeLabel(row.end, draft)}
                            </p>
                          </div>
                          <Badge status={row.kind} />
                          <Button
                            variant="outline"
                            onClick={() => setBlock(row)}
                          >
                            Edit
                          </Button>
                        </div>
                      ))}
                  </div>
                ) : (
                  <p className="muted small">No blocked times.</p>
                )}
              </section>
            )}
          </>
        )}
      </div>
      {block && (
        <BlockEditor
          workspace={workspace}
          block={block}
          revision={revision}
          onSavedVersion={setVersion}
          onClose={() => setBlock(undefined)}
        />
      )}
    </>
  );
}
function SettingsSections({
  labels,
  selected,
  onChange,
}: {
  labels: string[];
  selected: string;
  onChange: (value: string) => void;
}) {
  return (
    <nav className="studio-page-tabs" aria-label="Page sections">
      {labels.map((label) => (
        <button
          key={label}
          type="button"
          aria-pressed={selected === label}
          onClick={() => onChange(label)}
        >
          {label}
        </button>
      ))}
    </nav>
  );
}
function WebsiteImagePicker({
  multiple,
  onChange,
}: {
  multiple?: boolean;
  onChange: ChangeEventHandler<HTMLInputElement>;
}) {
  return (
    <span className="website-image-picker">
      <input
        className="sr-only"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple={multiple}
        onChange={onChange}
      />
      <Button asChild variant="outline">
        <span aria-hidden="true">
          <ImagePlus aria-hidden="true" />{" "}
          {multiple ? "Choose images" : "Choose logo"}
        </span>
      </Button>
    </span>
  );
}
export function WebsiteEditor({
  workspace,
  revision,
}: {
  workspace: Pick<Workspace, "settings" | "website">;
  revision?: number;
}) {
  const configuration = useSaveConfiguration("website");
  const [version, setVersion] = useState(revision);
  const [section, setSection] = useState(() =>
    typeof window !== "undefined" && window.location.hash === "#portfolio"
      ? "Portfolio"
      : "Content",
  );
  const [draft, setDraft] = useState(() => structuredClone(workspace.website));
  const [profile, setProfile] = useState(() => ({
    name: workspace.settings.name,
    accent: workspace.settings.accent,
    email: workspace.settings.email,
    phone: workspace.settings.phone,
    logo: workspace.settings.logo,
    policy: workspace.settings.policy,
    cancellation: workspace.settings.cancellation,
  }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const move = (index: number, offset: number) =>
    setDraft((current) => {
      const portfolio = [...current.portfolio];
      [portfolio[index], portfolio[index + offset]] = [
        portfolio[index + offset],
        portfolio[index],
      ];
      return { ...current, portfolio };
    });
  async function save() {
    setBusy(true);
    setError("");
    try {
      if (
        !draft.headline.trim() ||
        !profile.name.trim() ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.email)
      )
        throw new Error(
          "Add a homepage headline, business name and valid email.",
        );
      if (
        draft.instagram &&
        !/^https:\/\/(www\.)?instagram\.com\//i.test(draft.instagram)
      )
        throw new Error(
          "Enter an Instagram profile URL starting with https://www.instagram.com/.",
        );
      if (draft.whatsapp && !/^\+?[0-9 ()-]{7,24}$/.test(draft.whatsapp))
        throw new Error("Enter a valid WhatsApp number with its country code.");
      if (!/^#[0-9a-f]{6}$/i.test(profile.accent))
        throw new Error("Enter a colour such as #704435 in General.");
      if (draft.portfolio.some((item) => !item.alt.trim()))
        throw new Error("Enter alternative text for each portfolio image.");
      if (version === undefined) {
        await commit((latest) => {
          latest.website = structuredClone(draft);
          Object.assign(latest.settings, profile);
        });
      } else {
        const saved = await configuration.mutateAsync({
          page: "website",
          revision: version,
          website: draft,
          settings: profile,
        });
        setVersion(saved.revision);
        setDraft(saved.website);
        setProfile((current) => ({ ...current, logo: saved.settings.logo }));
      }
      toast.success("Website changes published");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "The website could not be saved.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <PageHeader
        title="Website"
        description="Update the published portfolio, studio details and enquiry policy."
      >
        <Button variant="outline" asChild>
          <Link href="/">
            <ExternalLink /> View website
          </Link>
        </Button>
        <Button disabled={busy} onClick={save}>
          Publish changes
        </Button>
      </PageHeader>
      <ErrorText>{error}</ErrorText>
      <SettingsSections
        labels={["General", "Content", "Portfolio", "Testimonials", "Policies"]}
        selected={section}
        onChange={setSection}
      />
      <div className="surface mt-3">
        {section === "General" && (
          <section className="form-section">
            <h2>Brand and contact</h2>
            <div className="form-grid">
              {(
                [
                  { key: "name", label: "Business name" },
                  { key: "email", label: "Contact email" },
                  { key: "phone", label: "Contact phone" },
                ] as const
              ).map(({ key, label }) => (
                <Field label={label} key={key}>
                  <Input
                    type={
                      key === "email"
                        ? "email"
                        : key === "phone"
                          ? "tel"
                          : "text"
                    }
                    value={profile[key]}
                    onChange={(e) =>
                      setProfile((current) => ({
                        ...current,
                        [key]: e.target.value,
                      }))
                    }
                  />
                </Field>
              ))}
              <div className="form-grid">
                <Field label="Brand colour swatch">
                  <Input
                    type="color"
                    value={
                      /^#[0-9a-f]{6}$/i.test(profile.accent)
                        ? profile.accent
                        : "#704435"
                    }
                    onChange={(event) =>
                      setProfile({ ...profile, accent: event.target.value })
                    }
                  />
                </Field>
                <Field label="Brand colour value">
                  <Input
                    value={profile.accent}
                    maxLength={7}
                    onChange={(event) =>
                      setProfile({ ...profile, accent: event.target.value })
                    }
                  />
                </Field>
              </div>
              <Field label="Instagram profile URL">
                <Input
                  value={draft.instagram}
                  onChange={(e) =>
                    setDraft((current) => ({
                      ...current,
                      instagram: e.target.value,
                    }))
                  }
                />
              </Field>
              <Field label="WhatsApp number">
                <Input
                  value={draft.whatsapp}
                  onChange={(e) =>
                    setDraft((current) => ({
                      ...current,
                      whatsapp: e.target.value,
                    }))
                  }
                />
              </Field>
              <Field label="Business logo">
                <WebsiteImagePicker
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (file)
                      try {
                        const logo = await readPhoto(file);
                        setProfile((current) => ({ ...current, logo }));
                      } catch (err) {
                        setError(String(err));
                      }
                  }}
                />
              </Field>
              {profile.logo && (
                <Button
                  variant="outline"
                  onClick={() =>
                    setProfile((current) => ({ ...current, logo: "" }))
                  }
                >
                  Remove logo
                </Button>
              )}
            </div>
          </section>
        )}
        {section === "Content" && (
          <section className="form-section">
            <h2>Homepage and about</h2>
            <div className="stack">
              {(
                [
                  { key: "headline", label: "Homepage headline" },
                  { key: "intro", label: "Homepage introduction" },
                  { key: "about", label: "About the artist" },
                ] as const
              ).map(({ key, label }) => (
                <Field label={label} key={key}>
                  {key === "headline" ? (
                    <Input
                      value={draft[key]}
                      onChange={(e) =>
                        setDraft((current) => ({
                          ...current,
                          [key]: e.target.value,
                        }))
                      }
                    />
                  ) : (
                    <textarea
                      value={draft[key]}
                      onChange={(e) =>
                        setDraft((current) => ({
                          ...current,
                          [key]: e.target.value,
                        }))
                      }
                    />
                  )}
                </Field>
              ))}
            </div>
          </section>
        )}
        {section === "Portfolio" && (
          <section className="form-section scroll-mt-20" id="portfolio">
            <h2>Portfolio</h2>
            <Field
              label="Add portfolio images"
              hint="The first image is used on the homepage."
            >
              <WebsiteImagePicker
                multiple
                onChange={async (e) => {
                  const files = Array.from(e.target.files ?? []);
                  e.target.value = "";
                  setBusy(true);
                  setError("");
                  try {
                    const images = await Promise.all(
                      files.map(async (file) => ({
                        id: uid(),
                        src: await readPhoto(file),
                        alt: file.name
                          .replace(/\.[^.]+$/, "")
                          .replace(/[-_]/g, " "),
                      })),
                    );
                    setDraft((current) => ({
                      ...current,
                      portfolio: [...current.portfolio, ...images],
                    }));
                  } catch (err) {
                    setError(String(err));
                  } finally {
                    setBusy(false);
                  }
                }}
              />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2 mt-3">
              {draft.portfolio.map((image, index) => (
                <div className="surface p-3 stack" key={image.id}>
                  <Media
                    src={image.src}
                    alt={image.alt}
                    className="w-full aspect-[4/3] rounded-lg object-cover"
                  />
                  <Field label="Alternative text">
                    <Input
                      value={image.alt}
                      onChange={(e) =>
                        setDraft((current) => ({
                          ...current,
                          portfolio: current.portfolio.map((row) =>
                            row.id === image.id
                              ? { ...row, alt: e.target.value }
                              : row,
                          ),
                        }))
                      }
                    />
                  </Field>
                  <div className="flex gap-2">
                    <Button
                      aria-label="Move image earlier"
                      variant="outline"
                      size="icon"
                      disabled={index === 0}
                      onClick={() => move(index, -1)}
                    >
                      <ArrowUp />
                    </Button>
                    <Button
                      aria-label="Move image later"
                      variant="outline"
                      size="icon"
                      disabled={index === draft.portfolio.length - 1}
                      onClick={() => move(index, 1)}
                    >
                      <ArrowDown />
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() =>
                        setDraft((current) => ({
                          ...current,
                          portfolio: current.portfolio.filter(
                            (row) => row.id !== image.id,
                          ),
                        }))
                      }
                    >
                      <Trash2 /> Remove
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
        {section === "Testimonials" && (
          <section className="form-section">
            <h2>Testimonials</h2>
            <div className="stack">
              {draft.testimonials.map((item) => (
                <div className="form-grid divider" key={item.id}>
                  {(["name", "quote"] as const).map((key) => (
                    <Field
                      key={key}
                      label={key === "name" ? "Customer name" : "Testimonial"}
                    >
                      <Input
                        value={item[key]}
                        onChange={(e) =>
                          setDraft((current) => ({
                            ...current,
                            testimonials: current.testimonials.map((row) =>
                              row.id === item.id
                                ? { ...row, [key]: e.target.value }
                                : row,
                            ),
                          }))
                        }
                      />
                    </Field>
                  ))}
                  <Button
                    className="justify-self-start"
                    variant="ghost"
                    onClick={() =>
                      setDraft((current) => ({
                        ...current,
                        testimonials: current.testimonials.filter(
                          (row) => row.id !== item.id,
                        ),
                      }))
                    }
                  >
                    <Trash2 /> Remove testimonial
                  </Button>
                </div>
              ))}
              <Button
                className="justify-self-start"
                variant="outline"
                onClick={() =>
                  setDraft((current) => ({
                    ...current,
                    testimonials: [
                      ...current.testimonials,
                      { id: uid(), name: "", quote: "" },
                    ],
                  }))
                }
              >
                <Plus /> Add testimonial
              </Button>
            </div>
          </section>
        )}
        {section === "Policies" && (
          <section className="form-section stack">
            <h2>Policies</h2>
            <Field label="Cancellation policy">
              <textarea
                value={profile.cancellation}
                onChange={(event) =>
                  setProfile({ ...profile, cancellation: event.target.value })
                }
              />
            </Field>
            <Field label="Booking policy">
              <textarea
                value={profile.policy}
                onChange={(e) =>
                  setProfile((current) => ({
                    ...current,
                    policy: e.target.value,
                  }))
                }
              />
            </Field>
          </section>
        )}
      </div>
    </>
  );
}
export function Notifications({ workspace }: { workspace: Workspace }) {
  const [unread, setUnread] = useState(false);
  const [error, setError] = useState("");
  const now = useNow();
  const feed = notificationFeed(workspace, now);
  const rows = feed.filter((row) => !unread || !row.read);
  function read(id?: string) {
    void commit((latest) => {
      for (const row of notificationFeed(latest, Date.now())) {
        if (id && row.id !== id) continue;
        const saved = latest.notices.find((notice) => notice.id === row.id);
        if (saved) saved.read = true;
        else latest.notices.push({ ...row, read: true });
      }
    }).catch((err) => setError(String(err)));
  }
  return (
    <>
      <PageHeader
        title="Notifications"
        description="Review recent activity in your studio workspace."
      >
        <Button
          variant="outline"
          disabled={!feed.some((row) => !row.read)}
          onClick={() => read()}
        >
          Mark all as read
        </Button>
      </PageHeader>
      <ErrorText>{error}</ErrorText>
      <div className="surface">
        <div className="panel-heading">
          <label className="check">
            <input
              type="checkbox"
              checked={unread}
              onChange={(e) => setUnread(e.target.checked)}
            />
            Unread only
          </label>
        </div>
        {rows.length ? (
          rows.map((row) => (
            <div
              key={row.id}
              className="flex flex-wrap items-center justify-between gap-3 border-b border-border last:border-0 p-4"
            >
              <div>
                <Link
                  href={row.href}
                  onClick={() => read(row.id)}
                  className="strong hover:underline"
                >
                  {row.title}
                </Link>
                <p>{row.message}</p>
                <p className="muted small">
                  {dateLabel(
                    dayOf(row.at, workspace.settings.timezone),
                    workspace.settings,
                  )}{" "}
                  · {timeLabel(row.at, workspace.settings)}
                </p>
              </div>
              {!row.read && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => read(row.id)}
                >
                  Mark as read
                </Button>
              )}
            </div>
          ))
        ) : (
          <Empty title="No notifications" />
        )}
      </div>
    </>
  );
}
