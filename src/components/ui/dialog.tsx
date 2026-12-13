"use client";
import { Dialog as Primitive } from "radix-ui";
import { X } from "lucide-react";
import { useRef, type ReactNode } from "react";
import { Button } from "./button";
export function Dialog({
  open,
  onChange,
  title,
  description,
  children,
}: {
  open: boolean;
  onChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  const opener = useRef<HTMLElement | null>(null);
  return (
    <Primitive.Root open={open} onOpenChange={onChange}>
      <Primitive.Portal>
        <Primitive.Overlay className="dialog-overlay" />
        <Primitive.Content
          className="dialog-panel"
          onOpenAutoFocus={() => {
            opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
          }}
          onCloseAutoFocus={(event) => {
            if (!opener.current?.isConnected || opener.current.matches(":disabled")) return;
            event.preventDefault();
            opener.current.focus({ preventScroll: true });
          }}
          {...(!description ? { "aria-describedby": undefined } : {})}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <Primitive.Title className="text-xl font-semibold">
                {title}
              </Primitive.Title>
              {description && (
                <Primitive.Description className="muted mt-1">
                  {description}
                </Primitive.Description>
              )}
            </div>
            <Primitive.Close asChild>
              <Button variant="ghost" size="icon" aria-label="Close dialog">
                <X size={17} />
              </Button>
            </Primitive.Close>
          </div>
          {children}
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
}
