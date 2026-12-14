"use client";

import { FlaskConicalIcon } from "lucide-react";
import { useId } from "react";
import { Switch } from "@/components/ui/switch";
import { useDemoSettings } from "./demoSettings";

/** Reviewer tools: reproduce a race condition (409) or a server outage (500). */
export function DemoPanel() {
  const [settings, setSettings] = useDemoSettings();
  const id = useId();

  return (
    <section aria-labelledby={`${id}-title`} className="grid gap-3 rounded-xl border border-dashed p-4">
      <h2 id={`${id}-title`} className="flex items-center gap-2 text-sm font-medium">
        <FlaskConicalIcon className="size-4 text-muted-foreground" aria-hidden />
        Демо-режим сервера
      </h2>

      <div className="flex items-start justify-between gap-3">
        <label htmlFor={`${id}-conflict`} className="grid gap-0.5 text-sm">
          <span>Конфликт при следующем сохранении</span>
          <span className="text-xs text-muted-foreground">
            Перед записью другой пользователь займёт запрошенное время — сервер ответит 409.
            При редактировании срабатывает, если бронь расширяется или переносится.
          </span>
        </label>
        <Switch
          id={`${id}-conflict`}
          checked={settings.conflictOnNextSave}
          onCheckedChange={(checked) => setSettings({ conflictOnNextSave: checked })}
        />
      </div>

      <div className="flex items-start justify-between gap-3">
        <label htmlFor={`${id}-errors`} className="grid gap-0.5 text-sm">
          <span>Сервер недоступен</span>
          <span className="text-xs text-muted-foreground">Все запросы завершаются ошибкой 500.</span>
        </label>
        <Switch
          id={`${id}-errors`}
          checked={settings.serverErrors}
          onCheckedChange={(checked) => setSettings({ serverErrors: checked })}
        />
      </div>
    </section>
  );
}
