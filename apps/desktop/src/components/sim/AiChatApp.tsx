import { useT } from "../../ui-strings";
import { readList, readRecord, readText } from "../../lib/screen-props";
import { useScreenText, type SimAppProps } from "./shared";

const ASSISTANT_SENDER = "assistant";

/** A chatbot window in generic styling. Every assistant message carries an "AI" label when `aiLabel` is set. */
export function AiChatApp({ screen }: SimAppProps) {
  const translate = useT();
  const text = useScreenText();
  const showLabel = screen["aiLabel"] === true;
  const draft = text(screen["draft"]);
  return (
    <div className="sim aichat" data-testid="sim-ai-chat">
      <div className="aichat-bar">
        <span className="aichat-logo" aria-hidden="true">
          ✨
        </span>
        <strong>{readText(screen["assistantName"])}</strong>
      </div>
      <div className="aichat-body">
        {readList(screen["messages"]).map((rawMessage, index) => {
          const message = readRecord(rawMessage);
          const fromAssistant = readText(message["from"]) === ASSISTANT_SENDER;
          return (
            <div key={index} className={`ai-row ${fromAssistant ? "assistant" : "learner"}`} data-testid={fromAssistant ? "ai-assistant-message" : "ai-learner-message"}>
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
        <div className="ai-draft" data-testid="ai-draft">
          <span className="ai-draft-label">{translate("aiDraft")}</span>
          <p>{draft}</p>
        </div>
      )}
    </div>
  );
}
