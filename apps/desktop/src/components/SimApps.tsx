import type { SimulatedAppKind } from "@saarthi/core";
import { readList, readRecord, readText, type ScreenProps } from "../lib/screen-props";
import { useT } from "../ui-strings";


function ChatApp({ screen }: { screen: ScreenProps }) {
  const translate = useT();
  const contact = readText(screen["contact"]);
  return (
    <div className="sim phone" data-testid="sim-chat">
      <div className="phone-bar">
        <span className="phone-dot" aria-hidden="true" />
        <strong>{contact || translate("appChat")}</strong>
      </div>
      <div className="chat-body">
        {readList(screen["messages"]).map((rawMessage, index) => {
          const chatMessage = readRecord(rawMessage);
          const mine = readText(chatMessage["from"]) === "me";
          return (
            <p key={index} className={`bubble ${mine ? "mine" : "theirs"}`} data-testid="chat-message">
              {readText(chatMessage["text"])}
            </p>
          );
        })}
      </div>
    </div>
  );
}

function MailApp({ screen }: { screen: ScreenProps }) {
  const translate = useT();
  const link = readRecord(screen["link"]);
  return (
    <div className="sim mail" data-testid="sim-mail">
      <div className="mail-bar">📧 {translate("appMail")}</div>
      <div className="mail-head">
        <h3 className="mail-subject">{readText(screen["subject"])}</h3>
        <p>
          <span className="muted">{translate("mailFrom")}: </span>
          <strong>{readText(screen["from"])}</strong>
        </p>
        <p className="mail-address" data-testid="mail-address">
          &lt;{readText(screen["fromAddress"])}&gt;
        </p>
      </div>
      <p className="mail-body">{readText(screen["body"])}</p>
      {readText(link["text"]) !== "" && (
        <p>
          {/* Inert on purpose: this is a simulation, links never navigate. */}
          <span className="fake-link" role="link" aria-disabled="true" data-testid="mail-link">
            {readText(link["text"])}
          </span>
          <span className="link-url" data-testid="mail-href">
            {readText(link["href"])}
          </span>
        </p>
      )}
    </div>
  );
}

function BrowserApp({ screen }: { screen: ScreenProps }) {
  const translate = useT();
  const url = readText(screen["url"]);
  const secure = url.startsWith("https://");
  return (
    <div className="sim browser" data-testid="sim-browser">
      <div className="browser-bar">
        <span className="traffic" aria-hidden="true">
          ● ● ●
        </span>
        <div className="address" data-testid="browser-url">
          <span aria-hidden="true">{secure ? "🔒" : "⚠️"}</span> {url}
        </div>
      </div>
      <div className="browser-page">
        <h3>{readText(screen["title"])}</h3>
        {readList(screen["fields"]).map((rawField, index) => {
          const field = readRecord(rawField);
          const secret = field["secret"] === true;
          const value = readText(field["value"]);
          return (
            <div key={index} className="page-field">
              <span className="page-label">{readText(field["label"])}</span>
              <span className="page-input" data-testid="browser-field">
                {secret ? (value === "" ? translate("secretField") : "•".repeat(Math.min(value.length, 12))) : value}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function NeutralCard() {
  const translate = useT();
  return (
    <div className="sim neutral" data-testid="sim-neutral">
      <span className="neutral-icon" aria-hidden="true">
        🖥️
      </span>
      <p>{translate("neutralApp")}</p>
    </div>
  );
}

/** Renders the simulated app for a scenario node. Unknown app or missing screen: a neutral card. */
export function SimApp({ app, screen }: { app: SimulatedAppKind; screen: ScreenProps | undefined }) {
  if (!screen) return <NeutralCard />;
  switch (app) {
    case "chat":
      return <ChatApp screen={screen} />;
    case "mail":
      return <MailApp screen={screen} />;
    case "browser":
      return <BrowserApp screen={screen} />;
    default:
      return <NeutralCard />;
  }
}
