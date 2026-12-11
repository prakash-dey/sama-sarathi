import { RUKO_TARGET_PROPS } from "../../lib/shell-apps";
import { useT } from "../../ui-strings";
import { Icon } from "../icons";
import { readRecord, readText } from "../../lib/screen-props";
import { useScreenText, type SimAppProps } from "./shared";

export function MailApp({ screen }: SimAppProps) {
  const translate = useT();
  const text = useScreenText();
  const link = readRecord(screen["link"]);
  const attachment = readRecord(screen["attachment"]);
  const hasLink = text(link["text"]) !== "";
  const hasAttachment = readText(attachment["name"]) !== "";
  // Ring the link if there is one, else the attachment, else the sender address.
  const rukoOn = (part: "link" | "attachment" | "address") => (part === (hasLink ? "link" : hasAttachment ? "attachment" : "address") ? RUKO_TARGET_PROPS : {});
  return (
    <div className="sim mail" data-testid="sim-mail">
      <div className="mail-bar">
        <Icon name="mail" /> {translate("appMail")}
      </div>
      <div className="mail-head">
        <h3 className="mail-subject">{text(screen["subject"])}</h3>
        <p>
          <span className="muted">{translate("mailFrom")}: </span>
          <strong>{text(screen["from"])}</strong>
        </p>
        <p className="mail-address" data-testid="mail-address" {...rukoOn("address")}>
          &lt;{readText(screen["fromAddress"])}&gt;
        </p>
      </div>
      <p className="mail-body">{text(screen["body"])}</p>
      {hasLink && (
        <p className="mail-link-row" {...rukoOn("link")}>
          {/* Inert on purpose: this is a simulation, links never navigate. */}
          <span className="fake-link" role="link" aria-disabled="true" data-testid="mail-link">
            {text(link["text"])}
          </span>
          <span className="link-url" data-testid="mail-href">
            {readText(link["href"])}
          </span>
        </p>
      )}
      {hasAttachment && (
        <p className="mail-attachment" data-testid="mail-attachment" {...rukoOn("attachment")}>
          <Icon name="attachment" /> <span className="muted">{translate("mailAttachment")}: </span>
          <strong>{readText(attachment["name"])}</strong>
        </p>
      )}
    </div>
  );
}
