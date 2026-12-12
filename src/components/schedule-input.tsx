"use client";

import { useRef, useState, type InputHTMLAttributes } from "react";
import { CalendarDays, Check, Clock } from "lucide-react";
import { enAU } from "date-fns/locale";
import { Calendar } from "./reui/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "./reui/ui/popover";

function dateKey(date: Date) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part) => String(part).padStart(2, "0"))
    .join("-");
}
const times = Array.from(
  { length: 288 },
  (_, slot) =>
    String(Math.floor(slot / 12)).padStart(2, "0") +
    ":" +
    String((slot % 12) * 5).padStart(2, "0"),
);

export function ScheduleInput(props: InputHTMLAttributes<HTMLInputElement>) {
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState<"date" | "time">();
  const hasDate = props.type !== "time";
  const hasTime = props.type !== "date";
  const combined = props.type === "datetime-local";
  const value = String(props.value ?? props.defaultValue ?? "");
  const day = hasDate ? value.slice(0, 10) : "";
  const time = combined ? value.slice(11, 16) : value;
  const selected = day ? new Date(day + "T12:00:00") : undefined;
  const min = String(props.min ?? "");
  const max = String(props.max ?? "");

  function choose(next: string) {
    if (input.current) {
      const setter = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )?.set;
      setter?.call(input.current, next);
      input.current.dispatchEvent(new Event("input", { bubbles: true }));
      input.current.dispatchEvent(new Event("change", { bubbles: true }));
    }
    setOpen(undefined);
  }

  return (
    <span className="schedule-input">
      <input
        {...props}
        ref={input}
        className={["input", props.className].filter(Boolean).join(" ")}
        data-combined={combined || undefined}
      />
      <span className="schedule-triggers">
        {hasDate && (
          <Popover
            open={open === "date"}
            onOpenChange={(show) => setOpen(show ? "date" : undefined)}
          >
            <PopoverTrigger
              type="button"
              aria-label="Choose date"
              disabled={props.disabled || props.readOnly}
            >
              <CalendarDays size={17} />
            </PopoverTrigger>
            <PopoverContent
              align="end"
              className="schedule-popup"
              aria-label="Choose date"
            >
              <Calendar
                mode="single"
                locale={enAU}
                weekStartsOn={1}
                autoFocus
                selected={selected}
                defaultMonth={
                  selected ??
                  (min ? new Date(min.slice(0, 10) + "T12:00:00") : undefined)
                }
                disabled={(date) =>
                  Boolean(
                    (min && dateKey(date) < min.slice(0, 10)) ||
                    (max && dateKey(date) > max.slice(0, 10)),
                  )
                }
                onSelect={(date) => {
                  if (date)
                    choose(
                      dateKey(date) + (combined ? "T" + (time || "09:00") : ""),
                    );
                }}
              />
              {!props.required && value && (
                <button
                  type="button"
                  className="schedule-clear"
                  onClick={() => choose("")}
                >
                  Clear date
                </button>
              )}
            </PopoverContent>
          </Popover>
        )}
        {hasTime && (
          <Popover
            open={open === "time"}
            onOpenChange={(show) => setOpen(show ? "time" : undefined)}
          >
            <PopoverTrigger
              type="button"
              aria-label="Choose time"
              disabled={props.disabled || props.readOnly}
            >
              <Clock size={17} />
            </PopoverTrigger>
            <PopoverContent
              align="end"
              className="schedule-popup schedule-time-popup"
              aria-label="Choose time"
            >
              <TimeOptions
                value={time}
                onChoose={(next) =>
                  choose(
                    combined ? (day || dateKey(new Date())) + "T" + next : next,
                  )
                }
                min={
                  combined
                    ? day === min.slice(0, 10)
                      ? min.slice(11)
                      : ""
                    : min
                }
                max={
                  combined
                    ? day === max.slice(0, 10)
                      ? max.slice(11)
                      : ""
                    : max
                }
              />
              {!combined && !props.required && value && (
                <button
                  type="button"
                  className="schedule-clear"
                  onClick={() => choose("")}
                >
                  Clear time
                </button>
              )}
            </PopoverContent>
          </Popover>
        )}
      </span>
    </span>
  );
}

function TimeOptions({
  value,
  onChoose,
  min,
  max,
}: {
  value: string;
  onChoose: (time: string) => void;
  min: string;
  max: string;
}) {
  const options = (
    value && !times.includes(value) ? [...times, value].sort() : times
  ).filter((time) => (!min || time >= min) && (!max || time <= max));
  const initial = Math.max(
    0,
    options.findIndex((time) => time >= (value || min || "09:00")),
  );
  const [active, setActive] = useState(initial);
  const list = useRef<HTMLDivElement>(null);

  if (!options.length)
    return <p className="schedule-clear">No times available</p>;

  return (
    <div
      className="schedule-time-options"
      role="group"
      aria-label="Time options"
      ref={list}
      onKeyDown={(event) => {
        const destinations: Record<string, number> = {
          ArrowUp: active - 1,
          ArrowDown: active + 1,
          PageUp: active - 7,
          PageDown: active + 7,
          Home: 0,
          End: options.length - 1,
        };
        const next = destinations[event.key];
        if (next === undefined) return;
        event.preventDefault();
        const index = Math.max(0, Math.min(next, options.length - 1));
        (list.current?.children[index] as HTMLButtonElement | undefined)?.focus(
          { preventScroll: true },
        );
      }}
    >
      {options.map((time, index) => (
        <button
          type="button"
          key={time}
          tabIndex={index === active ? 0 : -1}
          aria-pressed={time === value}
          onFocus={(event) => {
            setActive(index);
            event.currentTarget.scrollIntoView({ block: "nearest" });
          }}
          onClick={() => onChoose(time)}
        >
          <span>{time}</span>
          {time === value && <Check size={15} aria-hidden="true" />}
        </button>
      ))}
    </div>
  );
}
