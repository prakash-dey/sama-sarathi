import { useT, type UiKey } from "../../ui-strings";
import { readList, readRecord, readText } from "../../lib/screen-props";
import { useScreenText, type SimAppProps } from "./shared";

const KIND_ICONS: Record<string, string> = { folder: "📁", file: "📄", app: "⚙️", drive: "💾" };
const KIND_LABELS: Record<string, UiKey> = { folder: "fmKindFolder", file: "fmKindFile", app: "fmKindApp", drive: "fmKindDrive" };
const DEFAULT_KIND = "file";

export function FileManagerApp({ screen }: SimAppProps) {
  const translate = useT();
  const text = useScreenText();
  const dialog = readRecord(screen["dialog"]);
  const hasDialog = text(dialog["title"]) !== "";
  return (
    <div className="sim files" data-testid="sim-files">
      <div className="files-bar">
        <span aria-hidden="true">📂</span> <span data-testid="fm-location">{text(screen["location"])}</span>
      </div>
      <ul className="files-grid">
        {readList(screen["items"]).map((rawItem, index) => {
          const item = readRecord(rawItem);
          const kind = readText(item["kind"]) in KIND_ICONS ? readText(item["kind"]) : DEFAULT_KIND;
          const warning = item["warning"] === true;
          return (
            <li key={index} className={`fm-item${warning ? " warn" : ""}`} data-testid="fm-item" data-kind={kind}>
              <span className="fm-icon" aria-hidden="true">
                {KIND_ICONS[kind]}
                {warning && (
                  <span className="fm-warning" data-testid="fm-warning" role="img" aria-label={translate("fmWarning")}>
                    ⚠️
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
        <div className="fm-dialog" data-testid="fm-dialog" role="img" aria-label={text(dialog["title"])}>
          <strong className="fm-dialog-title">{text(dialog["title"])}</strong>
          <p>{text(dialog["body"])}</p>
        </div>
      )}
    </div>
  );
}
