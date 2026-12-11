import type { CentreSettings } from "@saarthi/core";
import { useEffect, useState } from "react";
import { useApp } from "../app-context";
import { ExportPanel } from "./ExportPanel";
import { LearnerDetailView } from "./LearnerDetailView";
import { LearnersPanel } from "./LearnersPanel";
import { PasswordPrompt } from "./PasswordPrompt";
import { SettingsPanel } from "./SettingsPanel";
import { UpdatesPanel } from "./UpdatesPanel";
import { useFT, type FacilitatorKey } from "./facilitator-strings";
import { useCentreData } from "./use-centre-data";
import "./facilitator.css";

type Tab = "learners" | "updates" | "export" | "settings";
const TABS: { tab: Tab; label: FacilitatorKey }[] = [
  { tab: "learners", label: "tabLearners" },
  { tab: "updates", label: "tabUpdates" },
  { tab: "export", label: "tabExport" },
  { tab: "settings", label: "tabSettings" },
];

function Dashboard({ settings, onSettingsChanged }: { settings: CentreSettings; onSettingsChanged: (settings: CentreSettings) => void }) {
  const app = useApp();
  const translate = useFT();
  const data = useCentreData();
  const [tab, setTab] = useState<Tab>("learners");
  const [openLearnerId, setOpenLearnerId] = useState<string | null>(null);

  const openProfile = data.profiles.find((profile) => profile.id === openLearnerId);
  const openOverview = data.overviews.find((overview) => overview.learnerId === openLearnerId);

  return (
    <section className="screen" data-testid="screen-facilitator">
      <div className="screen-head">
        <h1>
          {translate("facilitatorTitle")} <span className="muted">{settings.centreName}</span>
        </h1>
        <button type="button" className="btn" data-testid="facilitator-leave" onClick={() => app.navigate({ name: "welcome" })}>
          {translate("leave")}
        </button>
      </div>
      <div className="row" role="tablist">
        {TABS.map((entry) => (
          <button
            key={entry.tab}
            type="button"
            role="tab"
            aria-selected={tab === entry.tab}
            className={`btn big choice${tab === entry.tab ? " active" : ""}`}
            data-testid={`facilitator-tab-${entry.tab}`}
            onClick={() => {
              setTab(entry.tab);
              setOpenLearnerId(null);
            }}
          >
            {translate(entry.label)}
          </button>
        ))}
      </div>

      {tab === "learners" &&
        (openProfile && openOverview ? (
          <LearnerDetailView profile={openProfile} overview={openOverview} onBack={() => setOpenLearnerId(null)} onChanged={data.reload} />
        ) : (
          <LearnersPanel overviews={data.overviews} stuck={data.stuck} onOpen={setOpenLearnerId} />
        ))}
      {tab === "updates" && <UpdatesPanel settings={settings} />}
      {tab === "export" && <ExportPanel settings={settings} data={data} />}
      {tab === "settings" && <SettingsPanel settings={settings} onSaved={onSettingsChanged} />}
    </section>
  );
}

/** Facilitator entry: password first (or set-up, if this centre has no settings yet), then the dashboard. */
export function Facilitator() {
  const app = useApp();
  const translate = useFT();
  const [settings, setSettings] = useState<CentreSettings | null | undefined>(undefined);
  const [unlocked, setUnlocked] = useState(false);

  useEffect(() => {
    void app.runtime.settings.getCentreSettings().then(setSettings);
  }, [app.runtime]);

  if (settings === undefined) return null;
  if (settings === null) {
    return (
      <section className="screen narrow stack" data-testid="facilitator-not-set-up">
        <p className="notice">{translate("notSetUp")}</p>
        <button type="button" className="btn primary big" data-testid="start-setup" onClick={() => app.navigate({ name: "setup" })}>
          {translate("next")}
        </button>
      </section>
    );
  }
  if (!unlocked) return <PasswordPrompt settings={settings} onUnlocked={() => setUnlocked(true)} />;
  return <Dashboard settings={settings} onSettingsChanged={setSettings} />;
}
