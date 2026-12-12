"use client";
import { useState } from "react";
import { toast } from "sonner";
import { ErrorText, Field, Input } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { uid, type Block, type Workspace } from "@/lib/model";
import { commit } from "@/lib/repository";
import { useSaveConfiguration } from "./server-state";
import { timetable } from "@/lib/schedule";
import { addDays, clockOf, dayOf, instant, minute } from "@/lib/time";
export function BlockEditor({
  workspace,
  block,
  onClose,
  revision,
  onSavedVersion,
}: {
  workspace: Pick<Workspace, "settings">;
  block: Partial<Block>;
  onClose: () => void;
  revision?: number;
  onSavedVersion?: (revision: number) => void;
}) {
  const configuration = useSaveConfiguration("availability");
  const zone = workspace.settings.timezone;
  const [day] = useState(() =>
    block.start ? dayOf(block.start, zone) : dayOf(Date.now(), zone),
  );
  const [date, setDate] = useState(day);
  const wholeDays = Boolean(
    block.start &&
    block.end &&
    clockOf(block.start, zone) === "00:00" &&
    clockOf(block.end, zone) === "00:00" &&
    dayOf(block.start, zone) !== dayOf(block.end, zone),
  );
  const [endDate, setEndDate] = useState(() =>
    block.end
      ? addDays(dayOf(block.end, zone), wholeDays ? -1 : 0)
      : block.start
        ? dayOf(Date.parse(block.start) + 60 * minute, zone)
        : day,
  );
  const [startAt, setStartAt] = useState(
    block.start ? clockOf(block.start, zone) : "09:00",
  );
  const [endAt, setEndAt] = useState(
    block.end
      ? clockOf(block.end, zone)
      : block.start
        ? clockOf(Date.parse(block.start) + 60 * minute, zone)
        : "10:00",
  );
  const [allDay, setAllDay] = useState(wholeDays);
  const [label, setLabel] = useState(block.label ?? "");
  const [kind, setKind] = useState<Block["kind"]>(block.kind ?? "Blocked");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function save(remove = false) {
    setBusy(true);
    setError("");
    try {
      if (remove) {
        if (revision !== undefined && block.id) {
          const saved = await configuration.mutateAsync({
            page: "availability",
            revision,
            removeBlock: block.id,
          });
          onSavedVersion?.(saved.revision);
        } else
          await commit((latest) => {
            latest.blocks = latest.blocks.filter((row) => row.id !== block.id);
          });
      } else {
        const resolve = (
          day: string,
          time: string,
          original?: string,
          latest = false,
        ) =>
          original &&
          dayOf(original, zone) === day &&
          clockOf(original, zone) === time
            ? original
            : instant(day, time, zone, latest);
        const start = resolve(date, allDay ? "00:00" : startAt, block.start);
        const end = resolve(
          allDay ? addDays(endDate, 1) : endDate,
          allDay ? "00:00" : endAt,
          block.end,
          true,
        );
        if (!start || !end || start >= end)
          throw new Error("Choose a valid start and end time.");
        const updated = {
          id: block.id ?? uid(),
          label: label.trim() || kind,
          kind,
          start,
          end,
        };
        if (revision !== undefined) {
          const saved = await configuration.mutateAsync({
            page: "availability",
            revision,
            block: updated,
          });
          onSavedVersion?.(saved.revision);
        } else
          await commit((latest) => {
            if (
              timetable(latest).segments.some(
                (segment) =>
                  segment.start < Date.parse(end) &&
                  segment.end > Date.parse(start),
              )
            )
              throw new Error(
                "This block overlaps an appointment, travel or an active hold.",
              );
            latest.blocks = [
              ...latest.blocks.filter((row) => row.id !== updated.id),
              updated,
            ];
          });
      }
      toast.success(remove ? "Availability released" : "Time blocked");
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "The block could not be saved.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      open
      onChange={(value) => {
        if (!value) onClose();
      }}
      title={block.id ? "Edit blocked time" : "Block availability"}
    >
      <div className="stack mt-4">
        <div className="form-grid">
          <Field label="Label">
            <Input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Holiday, break or appointment"
            />
          </Field>
          <Field label="Type">
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value as Block["kind"])}
            >
              <option>Blocked</option>
              <option>Break</option>
              <option>Personal</option>
            </select>
          </Field>
          <Field label="Start date">
            <Input
              type="date"
              value={date}
              onChange={(e) => {
                setDate(e.target.value);
                if (endDate < e.target.value) setEndDate(e.target.value);
              }}
            />
          </Field>
          <Field label="End date">
            <Input
              type="date"
              min={date}
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </Field>
          {!allDay && (
            <>
              <Field label="Start time">
                <Input
                  type="time"
                  value={startAt}
                  onChange={(e) => setStartAt(e.target.value)}
                />
              </Field>
              <Field label="End time">
                <Input
                  type="time"
                  value={endAt}
                  onChange={(e) => setEndAt(e.target.value)}
                />
              </Field>
            </>
          )}
        </div>
        <label className="check">
          <input
            type="checkbox"
            checked={allDay}
            onChange={(e) => setAllDay(e.target.checked)}
          />
          All day
        </label>
        <ErrorText>{error}</ErrorText>
        <div className="flex justify-end gap-2">
          {block.id && (
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => save(true)}
            >
              Remove block
            </Button>
          )}
          <Button disabled={busy} onClick={() => save()}>
            Save blocked time
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
