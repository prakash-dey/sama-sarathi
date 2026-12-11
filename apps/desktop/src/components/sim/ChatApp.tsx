import { RUKO_TARGET_PROPS } from "../../lib/shell-apps";
import { useT } from "../../ui-strings";
import { Icon, type IconName } from "../icons";
import { lastIndexWhere, readList, readRecord, readText } from "../../lib/screen-props";
import { useScreenText, type SimAppProps } from "./shared";

const ATTACHMENT_ICONS: Record<string, IconName> = { image: "image", audio: "audio", video: "video", file: "attachment" };
const DEFAULT_ATTACHMENT_ICON: IconName = "attachment";

/** The message a Ruko spotlight rings: the one with an attachment, else the latest from the contact. */
function riskyMessageIndex(messages: unknown[]): number {
  const withAttachment = lastIndexWhere(messages, (message) => readText(readRecord(readRecord(message)["attachment"])["kind"]) !== "");
  if (withAttachment >= 0) return withAttachment;
  return lastIndexWhere(messages, (message) => readText(readRecord(message)["from"]) !== "me");
}

/** A messaging app in the style of the common phone chat apps (no real logos). */
export function ChatApp({ screen }: SimAppProps) {
  const translate = useT();
  const text = useScreenText();
  const contact = text(screen["contact"]);
  const contactNumber = readText(screen["contactNumber"]);
  const verified = screen["verified"] === true;
  const messages = readList(screen["messages"]);
  const riskyIndex = riskyMessageIndex(messages);
  return (
    <div className="sim phone" data-testid="sim-chat">
      <div className="phone-bar">
        <span className="phone-dot" aria-hidden="true" />
        <span className="phone-who">
          <strong data-testid="chat-contact">
            {contact || translate("appChat")}
            {verified && (
              <span className="verified-badge" data-testid="chat-verified" role="img" aria-label={translate("verifiedBadge")} title={translate("verifiedBadge")}>
                <Icon name="check" size={0.8} />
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
        {messages.map((rawMessage, index) => {
          const message = readRecord(rawMessage);
          const mine = readText(message["from"]) === "me";
          const attachment = readRecord(message["attachment"]);
          const attachmentKind = readText(attachment["kind"]);
          return (
            <div key={index} className={`bubble ${mine ? "mine" : "theirs"}`} data-testid="chat-message" {...(index === riskyIndex ? RUKO_TARGET_PROPS : {})}>
              {attachmentKind !== "" && (
                <div className={`chat-attachment ${attachmentKind}`} data-testid="chat-attachment" data-kind={attachmentKind}>
                  <span className="attachment-icon">
                    <Icon name={ATTACHMENT_ICONS[attachmentKind] ?? DEFAULT_ATTACHMENT_ICON} size={1.6} />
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
