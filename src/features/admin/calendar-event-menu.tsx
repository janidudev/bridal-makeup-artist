"use client";

import { AdminPrefetchLink as Link } from "./prefetch";
import { Ellipsis } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/reui/ui/dropdown-menu";
import type { StudioEvent } from "./calendar-data";

export function CalendarEventMenu({
  event,
  onOpen,
  className,
}: {
  event: StudioEvent;
  onOpen: () => void;
  className?: string;
}) {
  const item = event.appointment;
  const confirmed = item?.status === "Confirmed";
  const href = "/admin/bookings/" + item?.id;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          className={className}
          size="icon"
          variant="ghost"
          aria-label={
            "Actions for " + (event.customer || event.label || "calendar event")
          }
        >
          <Ellipsis aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-44 motion-reduce:animate-none"
      >
        <DropdownMenuItem onSelect={onOpen}>{confirmed ? "View booking" : "View appointment"}</DropdownMenuItem>
        {confirmed && (
          <>
            <DropdownMenuItem asChild>
              <Link href={href + "#appointment"}>Edit or reschedule</Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href={href + "?action=complete"}>Mark completed</Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild variant="destructive">
              <Link href={href + "?action=cancel"}>Cancel booking</Link>
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
