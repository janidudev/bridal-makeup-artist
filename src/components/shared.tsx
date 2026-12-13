"use client";
import { CircleAlert, ChevronRight, X, Search } from "lucide-react";
import { useId, type ReactNode, type InputHTMLAttributes } from "react";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";
import { ScheduleInput } from "./schedule-input";
import styles from "./workspace-skeleton.module.css";
export function Field({
  label,
  children,
  error,
  hint,
}: {
  label: string;
  children: ReactNode;
  error?: string;
  hint?: string;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {error && <small className="field-error">{error}</small>}
      {hint && <small className="muted">{hint}</small>}
    </label>
  );
}
export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  if (
    props.type === "date" ||
    props.type === "time" ||
    props.type === "datetime-local"
  )
    return <ScheduleInput {...props} />;
  return (
    <input
      {...props}
      className={["input", props.className].filter(Boolean).join(" ")}
    />
  );
}
export function PageHeader({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {children && <div className="heading-actions">{children}</div>}
    </div>
  );
}
export function Badge({ status }: { status: string }) {
  const classes: Record<string, string> = {
    New: "blue",
    Confirmed: "green",
    Accepted: "green",
    Completed: "neutral",
    "Under review": "amber",
    "Awaiting response": "purple",
    Cancelled: "red",
    Declined: "red",
    "Manual review": "amber",
    Active: "green",
    Held: "purple",
  };
  return (
    <span className={"badge " + (classes[status] ?? "neutral")}>
      <i />
      {status}
    </span>
  );
}
export function Empty({ title, detail }: { title: string; detail?: string }) {
  return (
    <div className="empty">
      <strong>{title}</strong>
      {detail && <p>{detail}</p>}
    </div>
  );
}
export function Loading({ error }: { error?: string }) {
  if (!error) {
    return (
      <div
        className={styles.workspace}
        role="status"
        aria-label="Loading workspace"
        aria-busy="true"
      >
        <span className="sr-only">Loading workspace</span>
        <div aria-hidden="true">
          <div className={styles.heading}>
            <div className={styles.headingCopy}>
              <span className={`${styles.bone} ${styles.title}`} />
              <span className={`${styles.bone} ${styles.subtitle}`} />
            </div>
            <span className={`${styles.bone} ${styles.action}`} />
          </div>
          <div className={styles.metrics}>
            {[0, 1, 2, 3].map((item) => (
              <div className={styles.card} key={item}>
                <span className={`${styles.bone} ${styles.label}`} />
                <span className={`${styles.bone} ${styles.value}`} />
                <span className={`${styles.bone} ${styles.caption}`} />
              </div>
            ))}
          </div>
          <div className={styles.panels}>
            <div className={styles.card}>
              <span className={`${styles.bone} ${styles.panelTitle}`} />
              <div className={styles.toolbar}>
                <span className={`${styles.bone} ${styles.search}`} />
                <span className={`${styles.bone} ${styles.filter}`} />
              </div>
              {[0, 1, 2, 3, 4].map((item) => (
                <div className={styles.row} key={item}>
                  <span className={`${styles.bone} ${styles.avatar}`} />
                  <div className={styles.rowCopy}>
                    <span className={`${styles.bone} ${styles.label}`} />
                    <span className={`${styles.bone} ${styles.caption}`} />
                  </div>
                  <span className={`${styles.bone} ${styles.badge}`} />
                </div>
              ))}
            </div>
            <div className={styles.card}>
              <span className={`${styles.bone} ${styles.panelTitle}`} />
              {[0, 1, 2, 3].map((item) => (
                <div className={styles.schedule} key={item}>
                  <span className={`${styles.bone} ${styles.caption}`} />
                  <span className={`${styles.bone} ${styles.appointment}`} />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="empty" role={error ? "alert" : "status"}>
      {error ? (
        <>
          <CircleAlert size={20} />
          <strong>Workspace unavailable</strong>
          <p>{error}</p>
          <Button variant="outline" onClick={() => location.reload()}>
            Try again
          </Button>
        </>
      ) : (
        <>
          <span className="sr-only">Loading workspace</span>
        </>
      )}
    </div>
  );
}
export function ErrorText({ children }: { children?: string }) {
  return children ? (
    <div role="alert" className="error-box">
      <CircleAlert size={16} />
      {children}
    </div>
  ) : null;
}
export function SearchInput({
  value,
  onChange,
  placeholder = "Search",
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  const id = useId();
  return (
    <div className="search-input">
      <label className="sr-only" htmlFor={id}>
        {placeholder}
      </label>
      <Search size={15} />
      <input
        id={id}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {value && (
        <Button
          variant="ghost"
          size="icon"
          aria-label="Clear search"
          onClick={() => onChange("")}
        >
          <X size={14} />
        </Button>
      )}
    </div>
  );
}
export function Confirm({
  title,
  children,
  onClose,
  onConfirm,
  busy,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  onConfirm: () => void;
  busy?: boolean;
}) {
  return (
    <Dialog
      open
      onChange={(open) => {
        if (!open) onClose();
      }}
      title={title}
    >
      <div className="muted my-4">{children}</div>
      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={onClose}>
          Go back
        </Button>
        <Button variant="destructive" disabled={busy} onClick={onConfirm}>
          {busy ? "Saving…" : title}
        </Button>
      </div>
    </Dialog>
  );
}
export function SectionTitle({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children?: ReactNode;
}) {
  return (
    <div className="section-heading">
      <div>
        <h2>{title}</h2>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}
export const Chevron = () => <ChevronRight size={15} className="muted" />;
export function Initials({ name }: { name: string }) {
  const letters = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();
  return (
    <span className="avatar" aria-hidden="true">
      {letters}
    </span>
  );
}
export function Duration({ value }: { value: number }) {
  return (
    <>
      {value >= 60 ? Math.floor(value / 60) + "h" : ""}
      {value >= 60 && value % 60 ? " " : ""}
      {value % 60 || value === 0 ? (value % 60) + "m" : ""}
    </>
  );
}
export function Media({
  src,
  alt,
  className,
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  // Local gallery uploads are data URLs in demo mode.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} className={className} />;
}
