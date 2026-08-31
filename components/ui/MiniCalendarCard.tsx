"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Card } from "./Card";
import { MiniMonthGrid } from "./MiniMonthGrid";
import { addMonths, formatMonthYear, startOfMonth } from "@/lib/calendar";

/** Mini-calendrier de sidebar : mois/jours réels, navigable, jour cliquable. */
export function MiniCalendarCard({
  eventDates,
  initialMonth,
}: {
  eventDates?: Set<string>;
  initialMonth?: Date;
}) {
  const [cursor, setCursor] = useState(() => startOfMonth(initialMonth ?? new Date()));
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(undefined);

  const selectDay = (date: Date) => {
    setSelectedDate(date);
    if (date.getMonth() !== cursor.getMonth() || date.getFullYear() !== cursor.getFullYear()) {
      setCursor(startOfMonth(date));
    }
  };

  return (
    <Card>
      <div className="mb-4 flex items-center justify-between">
        <p className="text-sm font-semibold text-ink">{formatMonthYear(cursor)}</p>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setCursor((c) => addMonths(c, -1))}
            aria-label="Mois précédent"
            className="rounded-full p-1 text-ink-muted hover:bg-paper hover:text-ink"
          >
            <ChevronLeft size={14} />
          </button>
          <button
            type="button"
            onClick={() => setCursor((c) => addMonths(c, 1))}
            aria-label="Mois suivant"
            className="rounded-full p-1 text-ink-muted hover:bg-paper hover:text-ink"
          >
            <ChevronRight size={14} />
          </button>
        </div>
      </div>
      <MiniMonthGrid month={cursor} eventDates={eventDates} selectedDate={selectedDate} onSelectDay={selectDay} />
    </Card>
  );
}
