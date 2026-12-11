import { useT } from "../../ui-strings";
import { readRecord, readText } from "../../lib/screen-props";
import { useScreenText, type SimAppProps } from "./shared";

export function MailApp({ screen }: SimAppProps) {
  const translate = useT();
  const text = useScreenText();
  const link = readRecord(screen["link"]);
  const attachment = readRecord(screen["attachment"]);
  return (
    <div className="sim mail" data-testid="sim-mail">
      <div className="mail-bar">
        <span aria-hidden="true">📧</span> {translate("appMail")}
      </div>
      <div className="mail-head">
        <h3 className="mail-subject">{text(screen["subject"])}</h3>
        <p>
          <span className="muted">{translate("mailFrom")}: </span>
          <strong>{text(screen["from"])}</strong>
        </p>
        <p className="mail-address" data-testid="mail-address">
          &lt;{readText(screen["fromAddress"])}&gt;
        </p>
      </div>
      <p className="mail-body">{text(screen["body"])}</p>
      {text(link["text"]) !== "" && (
        <p className="mail-link-row">
          {/* Inert on purpose: this is a simulation, links never navigate. */}
          <span className="fake-link" role="link" aria-disabled="true" data-testid="mail-link">
            {text(link["text"])}
          </span>
          <span className="link-url" data-testid="mail-href">
            {readText(link["href"])}
          </span>
        </p>
      )}
      {readText(attachment["name"]) !== "" && (
        <p className="mail-attachment" data-testid="mail-attachment">
          <span aria-hidden="true">📎</span> <span className="muted">{translate("mailAttachment")}: </span>
          <strong>{readText(attachment["name"])}</strong>
        </p>
      )}
    </div>
  );
}
