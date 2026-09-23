"use client";

import { getMonthMatrix, isSameDay, toISODate, WEEKDAY_LABELS_SHORT } from "@/lib/calendar";

export function MiniMonthGrid({
  month,
  eventDates,
  selectedDate,
  onSelectDay,
}: {
  month: Date;
  /** Dates (format ISO) portant un événement, affichées avec un point repère. */
  eventDates?: Set<string>;
  selectedDate?: Date;
  onSelectDay?: (date: Date) => void;
}) {
  const today = new Date();
  const cells = getMonthMatrix(month);

  return (
    <div className="grid grid-cols-7 gap-y-1 text-center text-xs">
      {WEEKDAY_LABELS_SHORT.map((label, i) => (
        <span key={i} className="pb-1 font-medium text-ink-muted">
          {label}
        </span>
      ))}
      {cells.map((cell) => {
        const iso = toISODate(cell.date);
        const isToday = isSameDay(cell.date, today);
        const isSelected = selectedDate ? isSameDay(cell.date, selectedDate) : false;
        const hasEvent = eventDates?.has(iso);

        const dayClasses = `relative mx-auto flex h-6 w-6 items-center justify-center rounded-full ${
          isSelected
            ? "bg-ink font-semibold text-white"
            : !cell.inMonth
              ? "text-ink-muted/40"
              : isToday
                ? "bg-accent-soft font-semibold text-accent"
                : "text-ink"
        }`;

        const dot = hasEvent && (
          <span
            className={`absolute -bottom-0.5 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full ${
              isSelected ? "bg-white" : "bg-danger"
            }`}
          />
        );

        if (!onSelectDay) {
          return (
            <span key={iso} className={dayClasses}>
              {cell.date.getDate()}
              {dot}
            </span>
          );
        }

        return (
          <button
            key={iso}
            type="button"
            onClick={() => onSelectDay(cell.date)}
            className={`${dayClasses} transition-colors ${!isSelected && !isToday ? "hover:bg-paper" : ""}`}
          >
            {cell.date.getDate()}
            {dot}
          </button>
        );
      })}
    </div>
  );
}
