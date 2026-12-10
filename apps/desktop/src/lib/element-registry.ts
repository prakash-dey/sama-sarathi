import type { MockAdapter } from "@saarthi/platform";
import { useCallback, useEffect, useRef } from "react";
import { ELEMENT_SYNC_MS } from "../config";

/**
 * Mirrors every [data-ui-role] element inside `root` to the adapter (role, name, app, rect from
 * getBoundingClientRect at sync time) and hides the ones that disappeared.
 */
export function useElementRegistry(adapter: MockAdapter, onChanged: () => void) {
  const rootRef = useRef<HTMLDivElement>(null);
  const known = useRef(new Map<string, { role: string; nameEn: string }>());
  const changedRef = useRef(onChanged);
  changedRef.current = onChanged;

  const sync = useCallback(() => {
    const root = rootRef.current;
    if (!root) return;
    const seen = new Set<string>();
    let changed = false;
    root.querySelectorAll<HTMLElement>("[data-ui-role]").forEach((element) => {
      const role = element.dataset["uiRole"] ?? "";
      const en = element.dataset["uiNameEn"] ?? "";
      const hi = element.dataset["uiNameHi"] ?? en;
      const app = element.dataset["uiApp"];
      const box = element.getBoundingClientRect();
      const key = `${role}|${en}|${app ?? ""}`;
      seen.add(key);
      if (!known.current.has(key)) {
        known.current.set(key, { role, nameEn: en });
        changed = true;
      }
      adapter.showElement({ role, name: { en, hi }, ...(app ? { app } : {}), rect: { x: box.left, y: box.top, width: box.width, height: box.height } });
    });
    for (const [key, entry] of [...known.current]) {
      if (!seen.has(key)) {
        adapter.hideElement(entry.role, entry.nameEn);
        known.current.delete(key);
        changed = true;
      }
    }
    if (changed) changedRef.current();
  }, [adapter]);

  useEffect(sync); // after every render
  useEffect(() => {
    const id = setInterval(sync, ELEMENT_SYNC_MS);
    window.addEventListener("resize", sync);
    return () => {
      clearInterval(id);
      window.removeEventListener("resize", sync);
    };
  }, [sync]);
  return rootRef;
}

