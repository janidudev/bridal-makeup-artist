import {
  ArrowRight, Ban, CalendarCheck, CalendarClock, CalendarPlus, Check, ChevronDown,
  FileText, History, LoaderCircle, MailQuestion, MessageSquare, NotebookPen, Send, X,
} from "lucide-react";
import type { ReactNode } from "react";
import { Badge, ErrorText } from "@/components/shared";
import { Button } from "@/components/ui/button";
import type { EnquiryAction, EnquiryActionPlan } from "./enquiry-action-plan";
import styles from "./appointment-editor.module.css";

export const enquiryActionDetails = {
  approve: { label: "Approve enquiry", icon: Check, variant: "default", description: "Let the customer know you can take their enquiry forward." },
  createQuote: { label: "Create quotation", icon: FileText, variant: "commercial", description: "Start with the services and pricing already recorded." },
  editQuote: { label: "Edit quotation", icon: FileText, variant: "commercial", description: "Update the services, prices or terms." },
  sendQuote: { label: "Send quotation", icon: Send, variant: "commercial", description: "Review the price and terms before sharing a private link." },
  confirm: { label: "Confirm booking", icon: CalendarCheck, variant: "default", description: "Check availability and reserve the appointment." },
  request: { label: "Request information", icon: MailQuestion, variant: "information", description: "Ask the customer for missing details." },
  hold: { label: "Reserve time temporarily", icon: CalendarClock, variant: "scheduling", description: "Keep the time available while the details are agreed." },
  release: { label: "Release temporary reservation", icon: CalendarClock, variant: "scheduling", description: "Make the time available again." },
  alternative: { label: "Suggest another date or time", icon: CalendarPlus, variant: "scheduling", description: "Offer the customer another appointment time." },
  reply: { label: "Add customer reply", icon: MessageSquare, variant: "neutral", description: "Record the reply in the activity history." },
  note: { label: "Add internal note", icon: NotebookPen, variant: "neutral", description: "Save a note for the studio." },
  decline: { label: "Decline enquiry", icon: X, variant: "negative", description: "Close the enquiry and optionally share a reason." },
  cancelEnquiry: { label: "Cancel enquiry", icon: Ban, variant: "neutral", description: "Close the enquiry and release any temporary reservation." },
} as const;

export function EnquiryManagement({
  status, facts, plan, booking, pending, busy, blocked, error, onAction, prefetchQuotation,
}: {
  status: string;
  facts: { label: string; value: ReactNode }[];
  plan: EnquiryActionPlan;
  booking?: ReactNode;
  pending?: EnquiryAction;
  busy: boolean;
  blocked: boolean;
  error?: string;
  onAction: (action: EnquiryAction) => void;
  prefetchQuotation: () => void;
}) {
  const { primary, supporting, negative, more, next } = plan;
  function actionButton(id: EnquiryAction, dominant = false) {
    const { icon: Icon, label, variant } = enquiryActionDetails[id];
    const running = pending === id;
    const warm = id === "createQuote" || id === "editQuote" || id === "sendQuote";
    const glyph = running ? <LoaderCircle aria-hidden="true" className="motion-safe:animate-spin" /> : <Icon aria-hidden="true" />;
    return (
      <Button key={id} variant={dominant ? "positive" : id === "confirm" ? "outline" : variant}
        className={styles.managementAction}
        disabled={busy || (blocked && id !== "note" && id !== "alternative")}
        onPointerEnter={warm ? prefetchQuotation : undefined}
        onFocus={warm ? prefetchQuotation : undefined}
        onClick={() => onAction(id)}>
        {glyph} {label}
        {dominant && <ArrowRight aria-hidden="true" className="ml-auto" />}
      </Button>
    );
  }
  return (
    <section aria-labelledby="manage-enquiry" className={"surface " + styles.management}>
      <div className="panel-heading flex flex-wrap items-center justify-between gap-2">
        <h2 id="manage-enquiry">Manage enquiry</h2>
        <span className={styles.managementStatus} aria-live="polite">
          <Badge key={status} status={status} />
        </span>
      </div>
      <div className={"form-section " + styles.managementBody}>
        <dl className={styles.managementFacts}>
          {facts.map(({ label, value }) => (
            <div key={label} className="min-w-0">
              <dt className="small muted">{label}</dt>
              <dd className="mt-1 break-words text-sm font-semibold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        <div className={styles.managementControls} aria-busy={busy}>
          {booking}
          {primary && (
            <div className={styles.managementPrimary}>
              {actionButton(primary, true)}
              <p className="small muted">{enquiryActionDetails[primary].description}</p>
            </div>
          )}
          {next && <p className="small muted">{next}</p>}
          {blocked && <p className="small muted" role="status">Save your changes to continue.</p>}
          {pending && <p className="sr-only" role="status">{enquiryActionDetails[pending].label} in progress.</p>}
          <ErrorText>{error}</ErrorText>
          {supporting.length > 0 && <div className={styles.managementOptions}>{supporting.map((id) => actionButton(id))}</div>}
          {negative.length > 0 && (
            <div className={styles.managementNegative}>{negative.map((id) => actionButton(id))}</div>
          )}
          <details className={styles.managementDetails}>
            <summary><ChevronDown size={16} aria-hidden="true" /> More actions</summary>
            <div className={styles.managementOptions}>
              {more.map((id) => actionButton(id))}
              <Button asChild variant="ghost" className={styles.managementAction}>
                <a href="#appointment-activity"><History aria-hidden="true" /> View activity</a>
              </Button>
            </div>
          </details>
        </div>
      </div>
    </section>
  );
}
