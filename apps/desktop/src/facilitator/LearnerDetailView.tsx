import { localize, type LearnerOverview, type LearnerProfile } from "@saarthi/core";
import { useState } from "react";
import { useApp } from "../app-context";
import { Avatar } from "../components/Avatars";
import { TOTAL_SCENARIOS } from "../curriculum";
import { useFT } from "./facilitator-strings";
import { StuckPointsList } from "./LearnersPanel";
import { formatQuiz, taskTitle } from "./labels";

interface LearnerDetailViewProps {
  profile: LearnerProfile;
  overview: LearnerOverview;
  onBack: () => void;
  /** Called after the profile changed or was deleted, so the list reloads. */
  onChanged: () => Promise<void>;
}

/** One learner: progress and skills always; detailed activity only if the learner allowed it. */
export function LearnerDetailView({ profile, overview, onBack, onChanged }: LearnerDetailViewProps) {
  const app = useApp();
  const translate = useFT();
  const { lang } = app;
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const dash = translate("quizNone");
  const tasks = app.content.tasks;

  const setConsent = async (recorded: boolean) => {
    const next: LearnerProfile = { ...profile, consent: { guardianConsentRecorded: recorded, recordedAt: new Date().toISOString() } };
    await app.store.saveProfile(next);
    await onChanged();
  };

  const deleteLearner = async () => {
    await app.store.deleteProfile(profile.id);
    await onChanged();
    onBack();
  };

  return (
    <section className="stack" data-testid="learner-detail">
      <div className="row">
        <Avatar id={profile.avatar} size={64} />
        <h2>
          {profile.name} <span className="muted">({profile.code})</span>
        </h2>
        <button type="button" className="btn" data-testid="detail-back" onClick={onBack}>
          {translate("backToList")}
        </button>
      </div>

      <div className="panel">
        <h3>{translate("detailProgress")}</h3>
        <ul className="plain-list">
          <li>{`${translate("colStories")}: ${overview.scenariosPassed}/${TOTAL_SCENARIOS}`}</li>
          <li>{`${translate("colQuiz")}: ${formatQuiz(overview.preQuiz, dash)} / ${formatQuiz(overview.postQuiz, dash)}`}</li>
          <li>{`${translate("colLastActive")}: ${overview.lastActiveAt ? new Date(overview.lastActiveAt).toLocaleString(lang) : translate("neverActive")}`}</li>
        </ul>
      </div>

      <div className="panel">
        <h3>{translate("detailSkills")}</h3>
        <ul className="plain-list" data-testid="detail-skills">
          {overview.skills.map((skill) => (
            <li key={skill.taskId} className="memory-row">
              {translate("skillRow", { task: localize(taskTitle(tasks, skill.taskId), lang), count: String(skill.timesDone) })}
              {skill.learned && <span className="chip ok">{translate("skillLearned")}</span>}
            </li>
          ))}
        </ul>
      </div>

      {overview.detail ? (
        <div className="panel" data-testid="detail-activity">
          <h3>{translate("detailQuestions")}</h3>
          {overview.detail.questions.length === 0 ? (
            <p className="muted">{translate("detailNoQuestions")}</p>
          ) : (
            <ul className="plain-list">
              {overview.detail.questions.map((question) => (
                <li key={`${question.at}:${question.text}`}>{question.text}</li>
              ))}
            </ul>
          )}
          <h3>{translate("detailStruggles")}</h3>
          <ul className="plain-list">
            {overview.detail.struggles.map((struggle) => (
              <li key={`${struggle.taskId}:${struggle.stepId}:${struggle.at}`}>{localize(taskTitle(tasks, struggle.taskId), lang)}</li>
            ))}
          </ul>
          <h3>{translate("detailStuck")}</h3>
          <StuckPointsList points={overview.detail.stuckPoints} tasks={tasks} />
        </div>
      ) : (
        <p className="notice" data-testid="detail-not-shared">
          {translate("detailNotShared")}
        </p>
      )}

      <div className="panel">
        <label className="row">
          <input type="checkbox" data-testid="consent-checkbox" checked={overview.guardianConsentRecorded} onChange={(event) => void setConsent(event.target.checked)} />
          <span>{translate("recordConsent")}</span>
        </label>
        {profile.consent?.guardianConsentRecorded && <p className="muted">{translate("consentRecordedAt", { date: new Date(profile.consent.recordedAt).toLocaleDateString(lang) })}</p>}
      </div>

      {confirmingDelete ? (
        <div className="panel risk" role="alertdialog" data-testid="delete-confirm">
          <p className="lead">{translate("deleteSure", { name: profile.name })}</p>
          <div className="row">
            <button type="button" className="btn danger big" data-testid="delete-confirm-yes" onClick={() => void deleteLearner()}>
              {translate("deleteConfirm")}
            </button>
            <button type="button" className="btn big" onClick={() => setConfirmingDelete(false)}>
              {translate("cancel")}
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="btn danger" data-testid="delete-learner" onClick={() => setConfirmingDelete(true)}>
          {translate("deleteLearner")}
        </button>
      )}
    </section>
  );
}
