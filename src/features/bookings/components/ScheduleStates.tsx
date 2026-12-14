import { CalendarXIcon, RefreshCwIcon, ServerCrashIcon } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

export function TimelineSkeleton() {
  return (
    <div className="grid gap-3 rounded-xl border bg-card p-4" aria-busy="true" aria-label="Загрузка расписания">
      {[56, 32, 88, 48, 64].map((height, index) => (
        <div key={index} className="flex gap-3">
          <Skeleton className="h-4 w-10" />
          <Skeleton className="flex-1" style={{ height }} />
        </div>
      ))}
    </div>
  );
}

export function ScheduleError({ message, onRetry, retrying }: { message: string; onRetry: () => void; retrying: boolean }) {
  return (
    <div className="grid place-items-center gap-3 rounded-xl border border-dashed bg-card px-6 py-12 text-center">
      <ServerCrashIcon className="size-8 text-destructive" aria-hidden />
      <div role="alert" className="grid gap-1">
        <p className="font-medium">Не удалось загрузить расписание</p>
        <p className="text-sm text-muted-foreground">{message}</p>
      </div>
      <Button variant="outline" size="lg" onClick={onRetry} disabled={retrying}>
        <RefreshCwIcon className={retrying ? "animate-spin" : undefined} aria-hidden />
        Повторить
      </Button>
    </div>
  );
}

export function StaleDataWarning({ onRetry }: { onRetry: () => void }) {
  return (
    <Alert>
      <ServerCrashIcon />
      <AlertTitle>Не удалось обновить расписание</AlertTitle>
      <AlertDescription>
        Показаны последние загруженные данные — они могли устареть.{" "}
        <button type="button" className="underline underline-offset-3" onClick={onRetry}>
          Обновить
        </button>
      </AlertDescription>
    </Alert>
  );
}

export function EmptyDay({ canBook }: { canBook: boolean }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-dashed px-4 py-3 text-sm text-muted-foreground">
      <CalendarXIcon className="size-5 shrink-0" aria-hidden />
      <p>
        На эту дату броней нет.
        {canBook && " Выберите свободное время на шкале ниже или нажмите «Новая бронь»."}
      </p>
    </div>
  );
}
