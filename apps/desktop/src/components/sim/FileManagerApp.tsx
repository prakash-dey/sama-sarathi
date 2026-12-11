import { rukoMarker } from "../../lib/ruko-target";
import { useT, type UiKey } from "../../ui-strings";
import { Icon, type IconName } from "../icons";
import { readList, readRecord, readText } from "../../lib/screen-props";
import { useScreenText, type SimAppProps } from "./shared";

const KIND_ICONS: Record<string, IconName> = { folder: "folder", file: "file", app: "gear", drive: "drive" };
const KIND_LABELS: Record<string, UiKey> = { folder: "fmKindFolder", file: "fmKindFile", app: "fmKindApp", drive: "fmKindDrive" };
const DEFAULT_KIND = "file";

export function FileManagerApp({ screen }: SimAppProps) {
  const translate = useT();
  const text = useScreenText();
  const dialog = readRecord(screen["dialog"]);
  const hasDialog = text(dialog["title"]) !== "";
  const items = readList(screen["items"]);
  // Ring the first item marked with a warning, else the dialog, else the first item.
  const warningIndex = items.findIndex((rawItem) => readRecord(rawItem)["warning"] === true);
  const fallbackTarget = warningIndex >= 0 ? `item:${readText(readRecord(items[warningIndex])["name"])}` : hasDialog ? "dialog" : `item:${readText(readRecord(items[0])["name"])}`;
  const markRuko = rukoMarker(screen, fallbackTarget);
  return (
    <div className="sim files" data-testid="sim-files">
      <div className="files-bar">
        <Icon name="folderOpen" /> <span data-testid="fm-location">{text(screen["location"])}</span>
      </div>
      <ul className="files-grid">
        {items.map((rawItem, index) => {
          const item = readRecord(rawItem);
          const kind = readText(item["kind"]) in KIND_ICONS ? readText(item["kind"]) : DEFAULT_KIND;
          const warning = item["warning"] === true;
          return (
            <li key={index} className={`fm-item${warning ? " warn" : ""}`} data-testid="fm-item" data-kind={kind} {...markRuko("item", readText(item["name"]))}>
              <span className="fm-icon">
                <Icon name={KIND_ICONS[kind] ?? "file"} size={2.4} />
                {warning && (
                  <span className="fm-warning" data-testid="fm-warning" role="img" aria-label={translate("fmWarning")}>
                    <Icon name="warning" size={1.2} />
                  </span>
                )}
              </span>
              <span className="fm-name">{readText(item["name"])}</span>
              <small className="muted">{translate(KIND_LABELS[kind] ?? "fmKindFile")}</small>
            </li>
          );
        })}
      </ul>
      {hasDialog && (
        <div className="fm-dialog" data-testid="fm-dialog" role="img" aria-label={text(dialog["title"])} {...markRuko("dialog")}>
          <strong className="fm-dialog-title">{text(dialog["title"])}</strong>
          <p>{text(dialog["body"])}</p>
        </div>
      )}
    </div>
  );
}
