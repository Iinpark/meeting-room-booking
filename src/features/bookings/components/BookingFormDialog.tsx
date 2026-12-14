"use client";

import { AlertCircleIcon, Loader2Icon, Trash2Icon } from "lucide-react";
import { useId, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { cn } from "@/lib/utils";
import { getErrorMessage, isApiError } from "@/api/errors";
import {
  BOOKING_RULES,
  canDeleteBooking,
  describeBooking,
  formatDateLong,
  formatDuration,
  formatTimeRange,
  getBookingStatus,
  getEndOptions,
  getStartOptions,
  isDateString,
  isTimeString,
  normalizeBookingInput,
  pickEnd,
  timeToMinutes,
  validateBooking,
  type Booking,
  type BookingField,
  type BookingInput,
  type TimeOption,
  type ValidationIssue,
  type ZonedNow,
} from "@/domain/booking";
import {
  useBookings,
  useCreateBooking,
  useDeleteBooking,
  useUpdateBooking,
} from "../api/queries";

export type BookingFormTarget =
  | { mode: "create"; initial: BookingInput }
  | { mode: "edit"; booking: Booking };

type Props = {
  target: BookingFormTarget;
  now: ZonedNow;
  onClose: () => void;
};

type FormValues = { date: string; start: string; end: string; title: string };

type ServerProblem = {
  title: string;
  message: string;
  conflicts?: Booking[];
};

const REASON_LABEL: Record<NonNullable<TimeOption["reason"]>, string> = {
  past: "прошло",
  busy: "занято",
};

/**
 * Rendered inside <Dialog>. Re-mounted (via `key`) for every opening, so the
 * form state always starts from the target.
 */
export function BookingFormDialog({ target, now, onClose }: Props) {
  const original = target.mode === "edit" ? target.booking : undefined;
  const initial: BookingInput = target.mode === "edit" ? target.booking : target.initial;

  const [values, setValues] = useState<FormValues>({
    date: initial.date,
    start: initial.start,
    end: initial.end,
    title: initial.title ?? "",
  });
  const [touched, setTouched] = useState<Partial<Record<BookingField, boolean>>>({});
  const [submitted, setSubmitted] = useState(false);
  const [serverProblem, setServerProblem] = useState<ServerProblem | null>(null);

  const createBooking = useCreateBooking();
  const updateBooking = useUpdateBooking();
  const deleteBooking = useDeleteBooking();
  const pending = createBooking.isPending || updateBooking.isPending || deleteBooking.isPending;

  // Bookings of the date chosen in the form (it may differ from the page's date).
  const dayQuery = useBookings(values.date);
  const dayBookings = dayQuery.data ?? [];

  const input = normalizeBookingInput(values);
  const issues = validateBooking(input, { now, existing: dayBookings, original });
  const slotContext = { date: values.date, bookings: dayBookings, now, original };
  const startOptions = withCurrentValue(getStartOptions(slotContext), values.start);
  const endOptions = withCurrentValue(
    getEndOptions({ ...slotContext, start: values.start }),
    values.end,
  );

  const ids = useId();
  const fieldRefs = useRef<Partial<Record<BookingField, HTMLElement | null>>>({});

  // Errors appear once the user touched a related field (changing the date
  // re-evaluates start/end) or tried to submit.
  const visibleIssue = (field: BookingField | "form"): ValidationIssue | undefined => {
    const shown =
      submitted ||
      touched[field === "form" ? "start" : field] ||
      (field !== "title" && (touched.date || touched.start || touched.end));
    return shown
      ? issues.find((issue) => issue.field === field && issue.code !== "BOOKING_FINISHED")
      : undefined;
  };

  function update(patch: Partial<FormValues>, ...touchedFields: BookingField[]) {
    setValues((current) => ({ ...current, ...patch }));
    setTouched((current) => ({
      ...current,
      ...Object.fromEntries(touchedFields.map((field) => [field, true])),
    }));
    setServerProblem(null);
  }

  function handleStartChange(start: string) {
    const previousDuration =
      isTimeString(values.start) && isTimeString(values.end)
        ? timeToMinutes(values.end) - timeToMinutes(values.start)
        : 60;
    const nextEndOptions = getEndOptions({ ...slotContext, start });
    const endStillValid = nextEndOptions.some(
      (option) => option.value === values.end && !option.disabled,
    );
    const end = endStillValid ? values.end : (pickEnd(start, previousDuration, nextEndOptions) ?? values.end);
    update({ start, end }, "start");
  }

  function handleServerError(error: unknown) {
    if (isApiError(error, "CONFLICT")) {
      setServerProblem({
        title: "Это время только что заняли",
        message:
          "Пока вы заполняли форму, слот забронировал кто-то другой. Расписание обновлено — выберите другое время, остальные данные сохранены.",
        conflicts: error.conflicts,
      });
    } else if (isApiError(error, "NOT_FOUND")) {
      setServerProblem({
        title: "Бронь больше не существует",
        message: "Похоже, её удалили. Закройте форму и создайте новую бронь при необходимости.",
      });
    } else if (isApiError(error, "VALIDATION_ERROR") || isApiError(error, "BOOKING_LOCKED")) {
      setServerProblem({ title: "Сервер отклонил изменения", message: error.message });
    } else {
      setServerProblem({
        title: "Не удалось сохранить",
        message: `${getErrorMessage(error)}. Введённые данные сохранены — попробуйте ещё раз.`,
      });
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    setSubmitted(true);
    setServerProblem(null);

    if (issues.length > 0) {
      const field = issues[0].field === "form" ? "start" : issues[0].field;
      fieldRefs.current[field]?.focus();
      return;
    }

    const describe = `${formatDateLong(input.date)}, ${formatTimeRange(input.start, input.end)}`;
    if (original) {
      updateBooking.mutate(
        // An empty title is sent explicitly so that clearing it removes it.
        { original, patch: { ...input, title: values.title.trim() } },
        {
          onSuccess: () => {
            toast.success("Бронь обновлена", { description: describe });
            onClose();
          },
          onError: handleServerError,
        },
      );
    } else {
      createBooking.mutate(input, {
        onSuccess: () => {
          toast.success("Бронь создана", { description: describe });
          onClose();
        },
        onError: handleServerError,
      });
    }
  }

  function handleDelete() {
    if (!original) return;
    deleteBooking.mutate(original, {
      onSuccess: () => {
        toast.success("Бронь удалена", { description: describeBooking(original) });
        onClose();
      },
      onError: (error) => {
        if (isApiError(error, "NOT_FOUND")) {
          toast.info("Эта бронь уже была удалена");
          onClose();
        } else {
          handleServerError(error);
        }
      },
    });
  }

  const status = original ? getBookingStatus(original, now) : undefined;
  const deletable = original ? canDeleteBooking(original, now) : false;
  // The booking may finish while the dialog is open: it then becomes read-only.
  const finished = status === "past";
  const startLocked = status === "ongoing";
  const otherBookings = dayBookings.filter((booking) => booking.id !== original?.id);
  const conflictIds = new Set(serverProblem?.conflicts?.map((booking) => booking.id));
  const overlap = visibleIssue("form");
  const duration =
    isTimeString(values.start) && isTimeString(values.end)
      ? timeToMinutes(values.end) - timeToMinutes(values.start)
      : 0;

  const describedBy = (field: BookingField, hint = false) =>
    cn(hint && `${ids}-${field}-hint`, visibleIssue(field) && `${ids}-${field}-error`) || undefined;

  return (
    <DialogContent
      className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md"
      showCloseButton={!pending}
      onEscapeKeyDown={(event) => pending && event.preventDefault()}
      onInteractOutside={(event) => pending && event.preventDefault()}
    >
      <DialogHeader>
        <DialogTitle>{original ? "Изменить бронь" : "Новая бронь"}</DialogTitle>
        <DialogDescription>
          Рабочий день {formatTimeRange(BOOKING_RULES.workdayStart, BOOKING_RULES.workdayEnd)},
          длительность от {BOOKING_RULES.minDurationMinutes} минут до{" "}
          {BOOKING_RULES.maxDurationMinutes / 60} часов.
          {startLocked && " Встреча уже идёт: можно изменить только время окончания и название."}
        </DialogDescription>
      </DialogHeader>

      <form
        id={`${ids}-form`}
        onSubmit={handleSubmit}
        noValidate
        aria-busy={pending}
        className="grid gap-4"
      >
        {finished && (
          <Alert>
            <AlertCircleIcon />
            <AlertTitle>Встреча уже завершилась</AlertTitle>
            <AlertDescription>Завершённые брони хранятся как история — изменить их нельзя.</AlertDescription>
          </Alert>
        )}

        {serverProblem && (
          <Alert variant="destructive">
            <AlertCircleIcon />
            <AlertTitle>{serverProblem.title}</AlertTitle>
            <AlertDescription>
              <p>{serverProblem.message}</p>
              {serverProblem.conflicts && serverProblem.conflicts.length > 0 && (
                <p>Занято: {serverProblem.conflicts.map(describeBooking).join(", ")}</p>
              )}
            </AlertDescription>
          </Alert>
        )}

        <div className="grid gap-1.5">
          <Label htmlFor={`${ids}-date`}>Дата</Label>
          <Input
            id={`${ids}-date`}
            ref={(element) => {
              fieldRefs.current.date = element;
            }}
            type="date"
            min={now.date}
            value={values.date}
            onChange={(event) => update({ date: event.target.value }, "date")}
            disabled={startLocked || finished}
            aria-invalid={Boolean(visibleIssue("date"))}
            aria-describedby={describedBy("date")}
            className="h-9"
            required
          />
          <FieldError id={`${ids}-date-error`} issue={visibleIssue("date")} />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="grid content-start gap-1.5">
            <Label htmlFor={`${ids}-start`}>Начало</Label>
            <NativeSelect
              id={`${ids}-start`}
              ref={(element) => {
                fieldRefs.current.start = element;
              }}
              value={values.start}
              onChange={(event) => handleStartChange(event.target.value)}
              disabled={startLocked || finished}
              aria-invalid={Boolean(visibleIssue("start"))}
              aria-describedby={describedBy("start")}
            >
              {startOptions.map((option) => (
                <option key={option.value} value={option.value} disabled={option.disabled}>
                  {option.value}
                  {option.reason ? ` — ${REASON_LABEL[option.reason]}` : ""}
                </option>
              ))}
            </NativeSelect>
            <FieldError id={`${ids}-start-error`} issue={visibleIssue("start")} />
          </div>

          <div className="grid content-start gap-1.5">
            <Label htmlFor={`${ids}-end`}>Окончание</Label>
            <NativeSelect
              id={`${ids}-end`}
              ref={(element) => {
                fieldRefs.current.end = element;
              }}
              value={values.end}
              onChange={(event) => update({ end: event.target.value }, "end")}
              disabled={finished}
              aria-invalid={Boolean(visibleIssue("end"))}
              aria-describedby={describedBy("end", duration > 0)}
            >
              {endOptions.length === 0 && <option value="">—</option>}
              {endOptions.map((option) => (
                <option key={option.value} value={option.value} disabled={option.disabled}>
                  {option.value}
                  {option.reason ? ` — ${REASON_LABEL[option.reason]}` : ""}
                </option>
              ))}
            </NativeSelect>
            {duration > 0 && (
              <p id={`${ids}-end-hint`} className="text-xs text-muted-foreground">
                Длительность: {formatDuration(duration)}
              </p>
            )}
            <FieldError id={`${ids}-end-error`} issue={visibleIssue("end")} />
          </div>
        </div>

        {overlap && (
          <p role="alert" className="text-sm text-destructive">
            {overlap.message}
          </p>
        )}

        <div className="grid gap-1.5">
          <Label htmlFor={`${ids}-title`}>
            Название <span className="font-normal text-muted-foreground">(необязательно)</span>
          </Label>
          <Input
            id={`${ids}-title`}
            ref={(element) => {
              fieldRefs.current.title = element;
            }}
            value={values.title}
            onChange={(event) => update({ title: event.target.value }, "title")}
            disabled={finished}
            maxLength={BOOKING_RULES.titleMaxLength}
            placeholder="Например, Daily"
            aria-invalid={Boolean(visibleIssue("title"))}
            aria-describedby={describedBy("title")}
            className="h-9"
            autoComplete="off"
          />
          <FieldError id={`${ids}-title-error`} issue={visibleIssue("title")} />
        </div>

        <section aria-labelledby={`${ids}-busy`} className="grid gap-1.5">
          <h3 id={`${ids}-busy`} className="text-xs font-medium text-muted-foreground">
            Занято {values.date === now.date ? "сегодня" : "в этот день"}
            {dayQuery.isFetching && (
              <span role="status" className="ml-1 inline-flex align-middle">
                <Loader2Icon className="size-3 animate-spin" aria-hidden />
                <span className="sr-only">Обновление расписания</span>
              </span>
            )}
          </h3>
          {!isDateString(values.date) ? (
            <p className="text-xs text-muted-foreground">Выберите дату</p>
          ) : dayQuery.isError && !dayQuery.data ? (
            <p className="text-xs text-destructive">Не удалось загрузить расписание этого дня</p>
          ) : otherBookings.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              {dayQuery.isLoading ? "Загрузка…" : "Свободно весь день"}
            </p>
          ) : (
            <ul className="flex flex-wrap gap-1.5">
              {otherBookings.map((booking) => (
                <li
                  key={booking.id}
                  className={cn(
                    "rounded-md px-1.5 py-0.5 text-xs tabular-nums",
                    conflictIds.has(booking.id)
                      ? "bg-destructive/15 font-medium text-destructive"
                      : "bg-muted text-muted-foreground",
                  )}
                >
                  {formatTimeRange(booking.start, booking.end)}
                  {conflictIds.has(booking.id) && <span className="sr-only"> (конфликт)</span>}
                </li>
              ))}
            </ul>
          )}
        </section>
      </form>

      <DialogFooter className="sm:justify-between">
        {original ? (
          <DeleteButton
            disabled={!deletable || pending}
            deleting={deleteBooking.isPending}
            reason={
              startLocked
                ? "Идущую встречу удалить нельзя"
                : finished
                  ? "Завершённую встречу удалить нельзя"
                  : undefined
            }
            onConfirm={handleDelete}
          />
        ) : (
          <span />
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row">
          <Button variant="outline" size="lg" onClick={onClose} disabled={pending}>
            Отмена
          </Button>
          <Button type="submit" form={`${ids}-form`} size="lg" disabled={pending || finished}>
            {(createBooking.isPending || updateBooking.isPending) && (
              <Loader2Icon className="animate-spin" aria-hidden />
            )}
            {createBooking.isPending || updateBooking.isPending
              ? "Сохранение…"
              : original
                ? "Сохранить"
                : "Забронировать"}
          </Button>
        </div>
      </DialogFooter>
    </DialogContent>
  );
}

/** Keeps the current value selectable-looking even when it is off the grid or taken. */
function withCurrentValue(options: TimeOption[], value: string): TimeOption[] {
  if (!value || options.some((option) => option.value === value)) return options;
  return [...options, { value, disabled: true }].sort((a, b) => a.value.localeCompare(b.value));
}

function FieldError({ id, issue }: { id: string; issue?: ValidationIssue }) {
  if (!issue) return null;
  return (
    <p id={id} className="text-xs text-destructive">
      {issue.message}
    </p>
  );
}

function DeleteButton({
  disabled,
  deleting,
  reason,
  onConfirm,
}: {
  disabled: boolean;
  deleting: boolean;
  reason?: string;
  onConfirm: () => void;
}) {
  return (
    <div className="flex flex-col gap-1">
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button variant="destructive" size="lg" disabled={disabled}>
            {deleting ? <Loader2Icon className="animate-spin" aria-hidden /> : <Trash2Icon aria-hidden />}
            {deleting ? "Удаление…" : "Удалить"}
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Удалить бронь?</AlertDialogTitle>
            <AlertDialogDescription>Время освободится для других. Отменить это действие нельзя.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Отмена</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={onConfirm}>
              Удалить
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {reason && <p className="text-xs text-muted-foreground">{reason}</p>}
    </div>
  );
}
