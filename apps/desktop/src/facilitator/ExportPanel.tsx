import type { CentreSettings } from "@saarthi/core";
import { useState } from "react";
import { useApp } from "../app-context";
import { isNativeShell } from "../native/runtime";
import { runExport } from "./export-service";
import { useFT } from "./facilitator-strings";
import { installedVersions } from "./installed-versions";
import type { CentreData } from "./use-centre-data";

/** Export to USB (F18): anonymised progress, with names only in a separate, opt-in file. */
export function ExportPanel({ settings, data }: { settings: CentreSettings; data: CentreData }) {
  const app = useApp();
  const translate = useFT();
  const [includeNames, setIncludeNames] = useState(false);
  const [message, setMessage] = useState<{ text: string; isError: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  const exportNow = async () => {
    setBusy(true);
    try {
      const versions = await installedVersions(app.runtime, app.content);
      const outcome = await runExport({
        sink: app.runtime.exporter,
        centre: settings,
        profiles: data.profiles,
        memoryByLearner: data.memoryByLearner,
        versions: { app: versions.app, content: versions.content },
        now: new Date(),
        includeNames,
      });
      if (outcome.status === "no-usb") setMessage({ text: translate("exportNoUsb"), isError: true });
      else {
        const key = outcome.destination.kind === "usb" ? "exportDoneUsb" : "exportDoneDownload";
        setMessage({ text: translate(key, { files: outcome.fileNames.join(", ") }), isError: false });
      }
    } catch {
      setMessage({ text: translate("exportError"), isError: true });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="panel stack" data-testid="facilitator-export">
      <h2>{translate("exportTitle")}</h2>
      <p>{translate("exportExplain")}</p>
      <label className="row">
        <input type="checkbox" data-testid="export-include-names" checked={includeNames} onChange={(event) => setIncludeNames(event.target.checked)} />
        <span>{translate("exportWithNames")}</span>
      </label>
      {includeNames && <p className="notice">{translate("exportNamesNote")}</p>}
      <div className="row">
        <button type="button" className="btn primary big" data-testid="export-button" disabled={busy || !data.loaded} onClick={() => void exportNow()}>
          {isNativeShell() ? translate("exportButton") : translate("exportButtonBrowser")}
        </button>
      </div>
      {message && (
        <p className={message.isError ? "error" : "notice"} role="status" data-testid="export-message">
          {message.text}
        </p>
      )}
    </div>
  );
}
