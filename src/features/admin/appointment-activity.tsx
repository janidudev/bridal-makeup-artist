import { Ban, CalendarCheck, CalendarClock, Check, FileText, History, Mail, MailQuestion, MessageSquare, NotebookPen, Send, X, type LucideIcon } from "lucide-react";
import { Empty } from "@/components/shared";
import type { Activity, Settings } from "@/lib/model";
import { dateLabel, dayOf, timeLabel } from "@/lib/time";
import styles from "./appointment-editor.module.css";

const events: Record<string, { title: string; icon: LucideIcon; audience?: string }> = {
  "Enquiry received": { title: "Enquiry received", icon: Mail, audience: "Customer enquiry" },
  "Enquiry approved": { title: "Enquiry approved", icon: Check, audience: "Customer communication" },
  "Request information": { title: "Information requested", icon: MailQuestion, audience: "Customer communication" },
  "Propose alternative": { title: "Another date or time suggested", icon: CalendarClock, audience: "Customer communication" },
  "Record customer reply": { title: "Customer reply added", icon: MessageSquare, audience: "Recorded by the studio" },
  "Quote draft saved": { title: "Quotation draft saved", icon: FileText },
  "Quote shared": { title: "Quotation shared", icon: Send, audience: "Customer communication" },
  "Quote accepted": { title: "Quotation accepted", icon: Check, audience: "Customer response" },
  "Quote changes requested": { title: "Quotation changes requested", icon: MessageSquare, audience: "Customer response" },
  "Enquiry accepted": { title: "Booking confirmed", icon: CalendarCheck },
  "Booking confirmed": { title: "Booking confirmed", icon: CalendarCheck, audience: "Customer communication" },
  "Booking created": { title: "Booking confirmed", icon: CalendarCheck, audience: "Customer communication" },
  "Booking rescheduled": { title: "Booking rescheduled", icon: CalendarClock, audience: "Customer communication" },
  "Enquiry declined": { title: "Enquiry declined", icon: X, audience: "Customer communication" },
  Declined: { title: "Enquiry declined", icon: X, audience: "Customer communication" },
  "Enquiry cancelled": { title: "Enquiry cancelled", icon: Ban, audience: "Customer communication" },
  Cancelled: { title: "Booking cancelled", icon: Ban, audience: "Customer communication" },
  "Add private note": { title: "Internal note added", icon: NotebookPen, audience: "Private to the studio" },
  "Temporary hold placed": { title: "Time reserved temporarily", icon: CalendarClock },
  "Hold released": { title: "Temporary reservation released", icon: CalendarClock },
};

export function AppointmentActivity({ entries, settings, emailActivity }: {
  entries: Activity[];
  settings: Settings;
  emailActivity?: Record<string, string>;
}) {
  return (
    <section id="appointment-activity" aria-labelledby="activity-heading" className="surface scroll-mt-24" tabIndex={-1}>
      <div className="panel-heading">
        <h2 id="activity-heading">Activity</h2>
      </div>
      <div className="form-section" role="log" aria-live="polite" aria-relevant="additions">
        {entries.length ? (
          <ol className={styles.timeline}>
            {entries.toReversed().map((entry) => {
              const event = events[entry.label];
              const Icon = event?.icon ?? History;
              const delivery = emailActivity?.[entry.id];
              return (
                <li key={entry.id} className={styles.timelineEntry}>
                  <span className={styles.timelineIcon}><Icon size={16} aria-hidden="true" /></span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">{event?.title ?? entry.label}</p>
                    <time dateTime={entry.at} className="muted small">
                      {dateLabel(dayOf(entry.at, settings.timezone), settings)} · {timeLabel(entry.at, settings)}
                    </time>
                    {(event?.audience || delivery) && (
                      <p className="muted small">{[event?.audience, delivery && "Email: " + delivery].filter(Boolean).join(" · ")}</p>
                    )}
                    {entry.note && <p className="mt-1 whitespace-pre-wrap wrap-break-word text-sm">{entry.note}</p>}
                  </div>
                </li>
              );
            })}
          </ol>
        ) : <Empty title="No activity yet" />}
      </div>
    </section>
  );
}
