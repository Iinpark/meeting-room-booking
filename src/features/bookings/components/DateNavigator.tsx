"use client";

import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { addDays, isDateString, type DateString } from "@/domain/booking";

type Props = {
  date: DateString;
  today: DateString;
  onChange: (date: DateString) => void;
};

export function DateNavigator({ date, today, onChange }: Props) {
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Выбор даты">
      <Button
        variant="outline"
        size="icon-lg"
        onClick={() => onChange(addDays(date, -1))}
        aria-label="Предыдущий день"
      >
        <ChevronLeftIcon />
      </Button>
      <label htmlFor="schedule-date" className="sr-only">
        Дата
      </label>
      <Input
        id="schedule-date"
        type="date"
        value={date}
        onChange={(event) => {
          // Clearing the native picker yields "": keep the current date then.
          if (isDateString(event.target.value)) onChange(event.target.value);
        }}
        className="h-9 w-auto tabular-nums"
      />
      <Button
        variant="outline"
        size="icon-lg"
        onClick={() => onChange(addDays(date, 1))}
        aria-label="Следующий день"
      >
        <ChevronRightIcon />
      </Button>
      <Button variant="ghost" size="lg" onClick={() => onChange(today)} disabled={date === today}>
        Сегодня
      </Button>
    </div>
  );
}
