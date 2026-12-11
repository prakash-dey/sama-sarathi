import { localize, type LearnerOverview, type StuckPoint, type TaskDef } from "@saarthi/core";
import { useApp } from "../app-context";
import { Avatar } from "../components/Avatars";
import { TOTAL_SCENARIOS } from "../curriculum";
import { useFT } from "./facilitator-strings";
import { formatQuiz, taskTitle } from "./labels";

export function StuckPointsList({ points, tasks }: { points: StuckPoint[]; tasks: TaskDef[] }) {
  const { lang } = useApp();
  const translate = useFT();
  if (points.length === 0) return <p className="muted">{translate("stuckNone")}</p>;
  return (
    <ul className="plain-list" data-testid="stuck-points">
      {points.map((point) => (
        <li key={`${point.taskId}:${point.stepIndex}`} className="memory-row">
          {translate("stuckRow", { task: localize(taskTitle(tasks, point.taskId), lang), step: String(point.stepIndex + 1), count: String(point.count) })}
        </li>
      ))}
    </ul>
  );
}

interface LearnersPanelProps {
  overviews: LearnerOverview[];
  stuck: StuckPoint[];
  onOpen: (learnerId: string) => void;
}

/** The learner table (F17): progress at a glance, plus where learners get stuck. */
export function LearnersPanel({ overviews, stuck, onOpen }: LearnersPanelProps) {
  const app = useApp();
  const translate = useFT();
  const dash = translate("quizNone");
  return (
    <div className="stack">
      {overviews.length === 0 ? (
        <p className="notice" data-testid="no-learners">
          {translate("noLearners")}
        </p>
      ) : (
        <table className="facilitator-table" data-testid="learner-table">
          <thead>
            <tr>
              <th scope="col">{translate("colLearner")}</th>
              <th scope="col">{translate("colCode")}</th>
              <th scope="col">{translate("colStories")}</th>
              <th scope="col">{translate("colQuiz")}</th>
              <th scope="col">{translate("colTasks")}</th>
              <th scope="col">{translate("colLastActive")}</th>
              <th scope="col">{translate("colConsent")}</th>
              <th scope="col" />
            </tr>
          </thead>
          <tbody>
            {overviews.map((overview) => (
              <tr key={overview.learnerId} data-testid={`learner-row-${overview.code}`}>
                <td>
                  <span className="row nowrap">
                    <Avatar id={overview.avatar} size={40} />
                    <strong>{overview.name}</strong>
                  </span>
                </td>
                <td>{overview.code}</td>
                <td>{`${overview.scenariosPassed}/${TOTAL_SCENARIOS}`}</td>
                <td>{`${formatQuiz(overview.preQuiz, dash)} / ${formatQuiz(overview.postQuiz, dash)}`}</td>
                <td>{overview.tasksLearned}</td>
                <td>{overview.lastActiveAt ? new Date(overview.lastActiveAt).toLocaleDateString(app.lang) : translate("neverActive")}</td>
                <td>
                  <span className={`chip${overview.guardianConsentRecorded ? " ok" : ""}`} data-testid={`consent-badge-${overview.code}`}>
                    {overview.guardianConsentRecorded ? translate("consentYes") : translate("consentNo")}
                  </span>
                </td>
                <td>
                  <button type="button" className="btn small" data-testid={`open-learner-${overview.code}`} onClick={() => onOpen(overview.learnerId)}>
                    {translate("openLearner")}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div className="panel">
        <h2>{translate("stuckTitle")}</h2>
        <StuckPointsList points={stuck} tasks={app.content.tasks} />
      </div>
    </div>
  );
}
