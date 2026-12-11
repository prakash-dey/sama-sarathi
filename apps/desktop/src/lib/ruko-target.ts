import { RUKO_TARGET_PROPS } from "./shell-apps";
import { readText, type ScreenProps } from "./screen-props";

/** Separates a target's part from its argument: "message:2", "item:Holiday.exe". */
const ARGUMENT_SEPARATOR = ":";

export interface RukoTarget {
  part: string;
  /** Index or name after the separator; empty when the part has none. */
  argument: string;
}

export function parseRukoTarget(value: string): RukoTarget {
  const at = value.indexOf(ARGUMENT_SEPARATOR);
  return at < 0 ? { part: value, argument: "" } : { part: value.slice(0, at), argument: value.slice(at + 1) };
}

/**
 * Decides which element of a simulated screen the Ruko spotlight rings. The screen's own `rukoTarget`
 * (docs/SCREENS.md) wins; `fallback` is the app's rule for screens that do not name one. `aliases` turn a
 * part that has to be looked up (e.g. "attachment" = the message that carries one) into a full target.
 * Returns a function that gives the marker props for an element, to spread onto it.
 */
export function rukoMarker(screen: ScreenProps, fallback: string, aliases: Record<string, string> = {}): (part: string, argument?: string | number) => Record<string, string> {
  const named = readText(screen["rukoTarget"]);
  const raw = named === "" ? fallback : named;
  const target = parseRukoTarget(aliases[raw] ?? raw);
  return (part, argument) => (part === target.part && (target.argument === "" || String(argument) === target.argument) ? { ...RUKO_TARGET_PROPS } : {});
}
