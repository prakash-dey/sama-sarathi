import type { CentreSettings, InstalledVersions, UpdateOutcome } from "@saarthi/core";
import type { PackReport, PackStatus } from "@saarthi/updates";
import { useCallback, useEffect, useState } from "react";
import { useApp } from "../app-context";
import { BUNDLED_CONTENT_VERSION, VOICE_PACK_ID } from "../config";
import { installFromScan, rollBackContent, scanForUpdates, updatesAvailable, type UpdateScan } from "../native/update-service";
import { useFT, type FacilitatorKey } from "./facilitator-strings";
import { installedVersions } from "./installed-versions";

/** One plain-language sentence per status (see PackStatus in @saarthi/updates). */
const STATUS_TEXT: Record<PackStatus, FacilitatorKey> = {
  newer: "updateStatusNewer",
  current: "updateStatusCurrent",
  older: "updateStatusOlder",
  "bad-signature": "updateStatusBadSignature",
  "unknown-key": "updateStatusUnknownKey",
  invalid: "updateStatusInvalid",
  "needs-newer-app": "updateStatusNeedsApp",
  "not-for-this-app": "updateStatusNotForThisApp",
};

function packLabelKey(report: PackReport): FacilitatorKey | null {
  if (report.kind === "app") return "updateKindApp";
  if (report.packId === VOICE_PACK_ID) return "updateKindVoice";
  return report.kind === "content" ? "updateKindContent" : null;
}

/** Statuses that mean "do not use this pack", shown as warnings. */
const UNSAFE_STATUSES: readonly PackStatus[] = ["bad-signature", "unknown-key", "invalid"];

/** Updates (F21): installed versions, packs found on USB, install and roll back content. */
export function UpdatesPanel({ settings }: { settings: CentreSettings }) {
  const app = useApp();
  const translate = useFT();
  const { runtime, reloadContent } = app;
  const [versions, setVersions] = useState<InstalledVersions | null>(null);
  const [voiceVersion, setVoiceVersion] = useState<string | null>(null);
  const [scan, setScan] = useState<UpdateScan | null>(null);
  const [scanning, setScanning] = useState(false);
  const [installing, setInstalling] = useState<string | null>(null);
  const [message, setMessage] = useState<{ text: string; isError: boolean } | null>(null);
  const [confirmingRollback, setConfirmingRollback] = useState(false);

  const labelOf = (report: PackReport): string => {
    const key = packLabelKey(report);
    return key ? translate(key) : report.packRef;
  };

  const refreshVersions = useCallback(async () => {
    setVersions(await installedVersions(runtime, app.content));
    setVoiceVersion(runtime.voicePackStore ? (await runtime.voicePackStore.versions()).content : null);
  }, [runtime, app.content]);
  useEffect(() => {
    void refreshVersions();
  }, [refreshVersions]);

  const rescan = async () => {
    setScanning(true);
    try {
      setScan(await scanForUpdates(runtime, settings.onlineUpdatesEnabled));
      await refreshVersions();
    } finally {
      setScanning(false);
    }
  };

  const lookForUpdates = async () => {
    setMessage(null);
    await rescan();
  };

  const describeOutcome = (outcome: UpdateOutcome) => {
    if (outcome.status === "installed") {
      const key = outcome.kind === "content" ? "updateInstalledContent" : "updateInstalledApp";
      setMessage({ text: translate(key, { version: outcome.version }), isError: false });
    } else if (outcome.status === "failed") setMessage({ text: translate("updateFailed", { reason: outcome.reason }), isError: true });
  };

  const install = async (report: PackReport) => {
    if (!scan) return;
    setInstalling(report.packRef);
    setMessage(null);
    try {
      const outcome = await installFromScan(scan, report.packRef);
      describeOutcome(outcome);
      if (outcome.status === "installed" && outcome.kind === "content") await reloadContent();
    } finally {
      setInstalling(null);
      await rescan();
    }
  };

  const rollBack = async () => {
    setConfirmingRollback(false);
    const outcome = await rollBackContent(runtime);
    if (outcome.status === "installed") {
      await reloadContent();
      setMessage({ text: translate("rollbackDone", { version: outcome.version }), isError: false });
    } else if (outcome.status === "failed") setMessage({ text: translate("rollbackNone"), isError: true });
    await rescan();
  };

  if (!updatesAvailable(runtime)) {
    return (
      <p className="notice" data-testid="updates-unavailable">
        {translate("updatesUnavailable")}
      </p>
    );
  }

  return (
    <div className="stack" data-testid="facilitator-updates">
      <h2>{translate("updatesTitle")}</h2>
      {versions && (
        <p data-testid="installed-versions">{translate("updatesInstalled", { app: versions.app, content: versions.content === BUNDLED_CONTENT_VERSION ? translate("updatesBundled") : versions.content })}</p>
      )}
      {runtime.voicePackStore && (
        <p data-testid="voice-version">
          {translate("updatesInstalledVoice", { voice: voiceVersion === null || voiceVersion === BUNDLED_CONTENT_VERSION ? translate("updatesVoiceNone") : voiceVersion })}
        </p>
      )}
      <p className="muted" data-testid="online-note">
        {settings.onlineUpdatesEnabled ? translate("updatesOnlineMissing") : translate("updatesOnlineOff")}
      </p>
      <div className="row">
        <button type="button" className="btn primary big" data-testid="updates-scan" disabled={scanning} onClick={() => void lookForUpdates()}>
          {scanning ? translate("updatesScanning") : translate("updatesScan")}
        </button>
        {versions?.previousContent && (
          <button type="button" className="btn big" data-testid="updates-rollback" onClick={() => setConfirmingRollback(true)}>
            {translate("rollbackContent", { version: versions.previousContent })}
          </button>
        )}
      </div>

      {confirmingRollback && versions?.previousContent && (
        <div className="panel risk" role="alertdialog" data-testid="rollback-confirm">
          <p className="lead">{translate("rollbackSure", { version: versions.previousContent })}</p>
          <div className="row">
            <button type="button" className="btn danger big" data-testid="rollback-confirm-yes" onClick={() => void rollBack()}>
              {translate("yes")}
            </button>
            <button type="button" className="btn big" onClick={() => setConfirmingRollback(false)}>
              {translate("no")}
            </button>
          </div>
        </div>
      )}

      {message && (
        <p className={message.isError ? "error" : "notice"} role="status" data-testid="updates-message">
          {message.text}
        </p>
      )}

      {scan && scan.reports.length === 0 && <p className="notice">{translate("updatesNothing")}</p>}
      {scan && scan.reports.length > 0 && (
        <ul className="plain-list" data-testid="pack-list">
          {scan.reports.map((report) => (
            <li key={report.packRef} className="panel" data-testid={`pack-${report.packRef}`} data-status={report.status}>
              <strong>{labelOf(report)}</strong>
              <p className={UNSAFE_STATUSES.includes(report.status) ? "error" : ""}>{translate(STATUS_TEXT[report.status], { version: report.version ?? "", minimum: report.detail ?? "" })}</p>
              {report.installable && (
                <button type="button" className="btn primary" data-testid={`install-${report.packRef}`} disabled={installing !== null} onClick={() => void install(report)}>
                  {installing === report.packRef ? translate("updateInstalling") : translate("updateInstall")}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
