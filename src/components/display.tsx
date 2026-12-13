"use client";
// Presentational helpers shared by the public site and the admin. Keep this file free of
// heavy dependencies (date picker, dialogs) so public pages do not download them.
import { CircleAlert } from "lucide-react";
import type { InputHTMLAttributes, ReactNode } from "react";
import { Button } from "./ui/button";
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
export function ErrorText({ children }: { children?: string }) {
  return children ? (
    <div role="alert" className="error-box">
      <CircleAlert size={16} />
      {children}
    </div>
  ) : null;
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
export function TextInput(props: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={["input", props.className].filter(Boolean).join(" ")}
    />
  );
}
