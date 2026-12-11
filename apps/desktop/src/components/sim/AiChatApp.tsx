import { rukoMarker } from "../../lib/ruko-target";
import { useT } from "../../ui-strings";
import { Icon } from "../icons";
import { lastIndexWhere, readList, readRecord, readText } from "../../lib/screen-props";
import { useScreenText, type SimAppProps } from "./shared";

const ASSISTANT_SENDER = "assistant";

/** A chatbot window in generic styling. Every assistant message carries an "AI" label when `aiLabel` is set. */
export function AiChatApp({ screen }: SimAppProps) {
  const translate = useT();
  const text = useScreenText();
  const showLabel = screen["aiLabel"] === true;
  const draft = text(screen["draft"]);
  const messages = readList(screen["messages"]);
  // Ring the draft if there is one, else what the learner just typed (that is what could leak), else the last message.
  const lastLearner = lastIndexWhere(messages, (message) => readText(readRecord(message)["from"]) !== ASSISTANT_SENDER);
  const markRuko = rukoMarker(screen, draft !== "" ? "draft" : `message:${lastLearner >= 0 ? lastLearner : messages.length - 1}`);
  return (
    <div className="sim aichat" data-testid="sim-ai-chat">
      <div className="aichat-bar">
        <span className="aichat-logo">
          <Icon name="assistant" size={1.2} />
        </span>
        <strong>{readText(screen["assistantName"])}</strong>
      </div>
      <div className="aichat-body">
        {messages.map((rawMessage, index) => {
          const message = readRecord(rawMessage);
          const fromAssistant = readText(message["from"]) === ASSISTANT_SENDER;
          return (
            <div key={index} className={`ai-row ${fromAssistant ? "assistant" : "learner"}`} data-testid={fromAssistant ? "ai-assistant-message" : "ai-learner-message"} {...markRuko("message", index)}>
              {fromAssistant && showLabel && (
                <span className="ai-chip" data-testid="ai-label" title={translate("aiLabelFull")} aria-label={translate("aiLabelFull")}>
                  {translate("aiLabel")}
                </span>
              )}
              <p className="ai-bubble">{text(message["text"])}</p>
            </div>
          );
        })}
      </div>
      {draft !== "" && (
        <div className="ai-draft" data-testid="ai-draft" {...markRuko("draft")}>
          <span className="ai-draft-label">{translate("aiDraft")}</span>
          <p>{draft}</p>
        </div>
      )}
    </div>
  );
}
