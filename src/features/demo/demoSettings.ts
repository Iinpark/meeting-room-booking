import { useSyncExternalStore } from "react";
import { DEMO_HEADERS } from "@/api/contract";

/**
 * Switches that make the mock server misbehave on purpose, so the reviewer
 * can see how the UI copes with races and outages. Not part of the product.
 */
export type DemoSettings = {
  /** The next create/update hits a slot "just taken" by someone else (409). */
  conflictOnNextSave: boolean;
  /** Every request fails with 500 while enabled. */
  serverErrors: boolean;
};

let settings: DemoSettings = { conflictOnNextSave: false, serverErrors: false };
const listeners = new Set<() => void>();

function setDemoSettings(patch: Partial<DemoSettings>) {
  settings = { ...settings, ...patch };
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useDemoSettings() {
  const value = useSyncExternalStore(subscribe, () => settings, () => settings);
  return [value, setDemoSettings] as const;
}

/** Headers for the HTTP client. The conflict switch is one-shot. */
export function getDemoHeaders(method: string): Record<string, string> {
  const headers: Record<string, string> = {};
  if (settings.serverErrors) headers[DEMO_HEADERS.simulateServerError] = "1";
  if (settings.conflictOnNextSave && (method === "POST" || method === "PATCH")) {
    headers[DEMO_HEADERS.simulateConflict] = "1";
    setDemoSettings({ conflictOnNextSave: false });
  }
  return headers;
}
