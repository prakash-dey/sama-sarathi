import { useT } from "../../ui-strings";
import { readList, readRecord, readText } from "../../lib/screen-props";
import { useScreenText, type SimAppProps } from "./shared";

const ATTACHMENT_ICONS: Record<string, string> = { image: "🖼️", audio: "🎙️", video: "🎬", file: "📎" };
const DEFAULT_ATTACHMENT_ICON = "📎";

/** A messaging app in the style of the common phone chat apps (no real logos). */
export function ChatApp({ screen }: SimAppProps) {
  const translate = useT();
  const text = useScreenText();
  const contact = text(screen["contact"]);
  const contactNumber = readText(screen["contactNumber"]);
  const verified = screen["verified"] === true;
  return (
    <div className="sim phone" data-testid="sim-chat">
      <div className="phone-bar">
        <span className="phone-dot" aria-hidden="true" />
        <span className="phone-who">
          <strong data-testid="chat-contact">
            {contact || translate("appChat")}
            {verified && (
              <span className="verified-badge" data-testid="chat-verified" role="img" aria-label={translate("verifiedBadge")} title={translate("verifiedBadge")}>
                ✔
              </span>
            )}
          </strong>
          {contactNumber !== "" && (
            <small className="phone-number" data-testid="chat-number">
              {contactNumber}
            </small>
          )}
        </span>
      </div>
      <div className="chat-body">
        {readList(screen["messages"]).map((rawMessage, index) => {
          const message = readRecord(rawMessage);
          const mine = readText(message["from"]) === "me";
          const attachment = readRecord(message["attachment"]);
          const attachmentKind = readText(attachment["kind"]);
          return (
            <div key={index} className={`bubble ${mine ? "mine" : "theirs"}`} data-testid="chat-message">
              {attachmentKind !== "" && (
                <div className={`chat-attachment ${attachmentKind}`} data-testid="chat-attachment" data-kind={attachmentKind}>
                  <span className="attachment-icon" aria-hidden="true">
                    {ATTACHMENT_ICONS[attachmentKind] ?? DEFAULT_ATTACHMENT_ICON}
                  </span>
                  <span>{text(attachment["label"])}</span>
                </div>
              )}
              {text(message["text"]) !== "" && <p className="bubble-text">{text(message["text"])}</p>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
