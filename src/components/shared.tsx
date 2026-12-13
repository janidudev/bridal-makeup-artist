"use client";
import { ChevronRight, X, Search } from "lucide-react";
import { useId, type ReactNode, type InputHTMLAttributes } from "react";
import { TextInput } from "./display";
export { Duration, ErrorText, Field, Loading, Media } from "./display";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";
import { ScheduleInput } from "./schedule-input";
export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  if (
    props.type === "date" ||
    props.type === "time" ||
    props.type === "datetime-local"
  )
    return <ScheduleInput {...props} />;
  return <TextInput {...props} />;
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
    Approved: "green",
    "Booking confirmed": "green",
    "Booking cancelled": "red",
    Completed: "neutral",
    "Under review": "amber",
    "Awaiting response": "purple",
    "Awaiting reply": "purple",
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
  variant = "destructive",
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  onConfirm: () => void;
  busy?: boolean;
  variant?: "destructive" | "positive";
}) {
  return (
    <Dialog
      open
      onChange={(open) => {
        if (!open && !busy) onClose();
      }}
      title={title}
    >
      <div className="muted my-4">{children}</div>
      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={onClose} disabled={busy}>
          Go back
        </Button>
        <Button variant={variant} disabled={busy} onClick={onConfirm}>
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
