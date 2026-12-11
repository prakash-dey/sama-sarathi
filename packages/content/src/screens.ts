/**
 * Shapes of `node.screen` per simulated app. Mirrors docs/SCREENS.md, which is the contract
 * with the UI (apps/desktop SimApps). Change both together.
 */
import { Collector, isJsonObject, isString } from "./collector.ts";
import type { JsonObject } from "./collector.ts";

type Shape =
  | { type: "text" }
  | { type: "plain" }
  | { type: "amount" }
  | { type: "string" }
  | { type: "boolean" }
  | { type: "enum"; values: readonly string[] }
  | { type: "array"; items: Shape }
  | { type: "object"; required: Record<string, Shape>; optional: Record<string, Shape> };

const TEXT: Shape = { type: "text" };
const PLAIN: Shape = { type: "plain" };
/** A money amount as bare digits ("4,500"): the sim app adds the ₹ symbol once, so content never carries "Rs" or "₹". */
const AMOUNT: Shape = { type: "amount" };
export const AMOUNT_PATTERN = /^\d[\d,]*(\.\d+)?$/;
const BOOLEAN: Shape = { type: "boolean" };

function object(required: Record<string, Shape>, optional: Record<string, Shape> = {}): Shape {
  return { type: "object", required, optional };
}
function list(items: Shape): Shape {
  return { type: "array", items };
}
function oneOf(...values: string[]): Shape {
  return { type: "enum", values };
}

const ATTACHMENT_KINDS = ["image", "audio", "video", "file"];
const ITEM_KINDS = ["folder", "file", "app", "drive"];
const WALLPAPERS = ["default", "plain"];

const APP_SHAPES: Record<string, Shape> = {
  chat: object(
    {
      contact: TEXT,
      messages: list(object({ from: oneOf("contact", "me"), text: TEXT }, { attachment: object({ kind: oneOf(...ATTACHMENT_KINDS), label: TEXT }) })),
    },
    { contactNumber: PLAIN, verified: BOOLEAN },
  ),
  mail: object({ from: TEXT, fromAddress: PLAIN, subject: TEXT, body: TEXT }, { link: object({ text: TEXT, href: PLAIN }), attachment: object({ name: PLAIN }) }),
  browser: object(
    { url: PLAIN, title: TEXT },
    {
      secure: BOOLEAN,
      body: TEXT,
      fields: list(object({ label: TEXT, value: { type: "string" } }, { secret: BOOLEAN })),
      button: TEXT,
      popup: object({ title: TEXT, body: TEXT, button: TEXT }, { phone: PLAIN }),
    },
  ),
  upi: object({ payee: TEXT, payeeId: PLAIN, amount: AMOUNT, requestType: oneOf("collect", "pay") }, { note: TEXT, pinPrompt: BOOLEAN }),
  "ai-chat": object({ assistantName: PLAIN, messages: list(object({ from: oneOf("learner", "assistant"), text: TEXT })), aiLabel: BOOLEAN }, { draft: TEXT }),
  "file-manager": object(
    { location: TEXT, items: list(object({ name: PLAIN, kind: oneOf(...ITEM_KINDS) }, { warning: BOOLEAN })) },
    { dialog: object({ title: TEXT, body: TEXT }) },
  ),
  desktop: object({}, { wallpaper: oneOf(...WALLPAPERS), notification: object({ app: TEXT, title: TEXT, body: TEXT }), lockScreen: BOOLEAN, windows: list(object({ title: TEXT })) }),
};

/** Every app's screen may name the element a Ruko spotlight rings (checked against the screen by `checkRukoTarget`). */
export const RUKO_TARGET_KEY = "rukoTarget";
export const SCREEN_SHAPES: Record<string, Shape> = Object.fromEntries(
  Object.entries(APP_SHAPES).map(([app, shape]) => [app, shape.type === "object" ? { ...shape, optional: { ...shape.optional, [RUKO_TARGET_KEY]: PLAIN } } : shape]),
);

function checkShape(collector: Collector, value: unknown, shape: Shape, path: string, ignoreKeys: readonly string[] = []): void {
  switch (shape.type) {
    case "text":
      collector.screenText(value, path);
      return;
    case "plain":
      if (!isString(value) || value.trim() === "") collector.add(path, "expected a non-empty plain string");
      return;
    case "amount":
      if (!isString(value) || !AMOUNT_PATTERN.test(value)) collector.add(path, 'expected bare digits like "4,500", with no "Rs" or "₹" (the app adds the symbol)');
      return;
    case "string":
      if (!isString(value)) collector.add(path, "expected a string");
      return;
    case "boolean":
      if (typeof value !== "boolean") collector.add(path, "expected a boolean");
      return;
    case "enum":
      if (!isString(value) || !shape.values.includes(value)) collector.add(path, `expected one of ${shape.values.join(" | ")}, got ${JSON.stringify(value)}`);
      return;
    case "array":
      if (!Array.isArray(value)) collector.add(path, "expected an array");
      else value.forEach((item: unknown, index: number) => checkShape(collector, item, shape.items, `${path}[${index}]`));
      return;
    case "object":
      checkObjectShape(collector, value, shape, path, ignoreKeys);
      return;
  }
}

function checkObjectShape(collector: Collector, value: unknown, shape: Extract<Shape, { type: "object" }>, path: string, ignoreKeys: readonly string[]): void {
  if (!isJsonObject(value)) {
    collector.add(path, "expected an object");
    return;
  }
  for (const [key, fieldShape] of Object.entries(shape.required)) {
    if (value[key] === undefined) collector.add(`${path}.${key}`, "is required");
    else checkShape(collector, value[key], fieldShape, `${path}.${key}`);
  }
  for (const [key, fieldShape] of Object.entries(shape.optional)) {
    if (value[key] !== undefined) checkShape(collector, value[key], fieldShape, `${path}.${key}`);
  }
  for (const key of Object.keys(value)) {
    if (!(key in shape.required) && !(key in shape.optional) && !ignoreKeys.includes(key)) collector.add(`${path}.${key}`, "unknown field for this app's screen");
  }
}

/** The scenario's app, whose screens may be overridden per node only by the capstone's desktop app. */
export const OVERRIDING_APP = "desktop";

export function checkScreen(collector: Collector, screen: JsonObject, scenarioApp: unknown, path: string): void {
  let app = scenarioApp;
  const override = screen["app"];
  if (override !== undefined) {
    if (scenarioApp !== OVERRIDING_APP) collector.add(`${path}.app`, `only a "${OVERRIDING_APP}" scenario may switch app per node`);
    else if (isString(override) && override in SCREEN_SHAPES) app = override;
    else collector.add(`${path}.app`, `expected one of ${Object.keys(SCREEN_SHAPES).join(" | ")}`);
  }
  const shape = typeof app === "string" ? SCREEN_SHAPES[app] : undefined;
  if (shape?.type === "object") checkObjectShape(collector, screen, shape, path, ["app"]);
  const target = screen[RUKO_TARGET_KEY];
  if (isString(target) && typeof app === "string") checkRukoTarget(collector, screen, app, target, `${path}.${RUKO_TARGET_KEY}`);
}

const ARGUMENT_SEPARATOR = ":";

function listOf(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}
function hasText(value: unknown): boolean {
  return value !== undefined && value !== null && value !== "";
}
function asObject(value: unknown): JsonObject {
  return isJsonObject(value) ? value : {};
}

/**
 * Whether one `rukoTarget` value names something that is really on this screen.
 * Plain parts need the thing to exist; `message:<n>`, `field:<n>`, `window:<n>` need a valid index; `item:<name>` needs an item of that name.
 */
function targetProblem(screen: JsonObject, app: string, part: string, argument: string): string | null {
  const index = Number(argument);
  const indexIn = (list: unknown[]) => Number.isInteger(index) && argument !== "" && index >= 0 && index < list.length;
  const present = (what: boolean, needs: string) => (what ? null : `needs ${needs} on this screen`);
  switch (app) {
    case "chat":
      if (part === "contact" && argument === "") return null;
      if (part === "attachment" && argument === "") return present(listOf(screen["messages"]).some((message) => hasText(asObject(asObject(message)["attachment"])["kind"])), "a message with an attachment");
      if (part === "message") return indexIn(listOf(screen["messages"])) ? null : "message:<n> needs a valid message number (counting from 0)";
      break;
    case "mail":
      if (argument === "" && ["sender", "subject", "body"].includes(part)) return null;
      if (part === "link" && argument === "") return present(hasText(asObject(screen["link"])["text"]), "a link");
      if (part === "attachment" && argument === "") return present(hasText(asObject(screen["attachment"])["name"]), "an attachment");
      break;
    case "browser":
      if (part === "address" && argument === "") return null;
      if (part === "body" && argument === "") return present(hasText(screen["body"]), "a body");
      if (part === "button" && argument === "") return present(hasText(screen["button"]), "a button");
      if (part === "popup" && argument === "") return present(hasText(asObject(screen["popup"])["title"]), "a popup");
      if (part === "field") return indexIn(listOf(screen["fields"])) ? null : "field:<n> needs a valid field number (counting from 0)";
      break;
    case "upi":
      if (argument === "" && ["payee", "amount"].includes(part)) return null;
      if (part === "actions" && argument === "") return present(screen["requestType"] === "collect", "a collect request");
      if (part === "pinPad" && argument === "") return present(screen["pinPrompt"] === true, "pinPrompt: true");
      break;
    case "ai-chat":
      if (part === "draft" && argument === "") return present(hasText(screen["draft"]), "a draft");
      if (part === "message") return indexIn(listOf(screen["messages"])) ? null : "message:<n> needs a valid message number (counting from 0)";
      break;
    case "file-manager":
      if (part === "dialog" && argument === "") return present(hasText(asObject(screen["dialog"])["title"]), "a dialog");
      if (part === "item") return listOf(screen["items"]).some((item) => asObject(item)["name"] === argument) ? null : "item:<name> needs an item with that exact name";
      break;
    case "desktop":
      if (part === "notification" && argument === "") return present(hasText(asObject(screen["notification"])["title"]), "a notification");
      if (part === "lock" && argument === "") return present(screen["lockScreen"] === true, "lockScreen: true");
      if (part === "window") return indexIn(listOf(screen["windows"])) ? null : "window:<n> needs a valid window number (counting from 0)";
      break;
  }
  return `"${part}${argument === "" ? "" : ARGUMENT_SEPARATOR + argument}" is not a valid target for the ${app} app (see docs/SCREENS.md)`;
}

export function checkRukoTarget(collector: Collector, screen: JsonObject, app: string, target: string, path: string): void {
  const separatorAt = target.indexOf(ARGUMENT_SEPARATOR);
  const part = separatorAt < 0 ? target : target.slice(0, separatorAt);
  const argument = separatorAt < 0 ? "" : target.slice(separatorAt + 1);
  const problem = targetProblem(screen, app, part, argument);
  if (problem) collector.add(path, problem);
}
