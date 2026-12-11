import { RUKO_TARGET_PROPS } from "../../lib/shell-apps";
import { useT } from "../../ui-strings";
import { Icon } from "../icons";
import { readList, readRecord, readText } from "../../lib/screen-props";
import { FakeButton, useScreenText, type SimAppProps } from "./shared";

const HTTPS_PREFIX = "https://";
const HIDDEN_DOTS_MAX = 12;

export function BrowserApp({ screen }: SimAppProps) {
  const translate = useT();
  const text = useScreenText();
  const url = readText(screen["url"]);
  // The screen may say so explicitly; otherwise https means secure.
  const secure = typeof screen["secure"] === "boolean" ? screen["secure"] : url.startsWith(HTTPS_PREFIX);
  const popup = readRecord(screen["popup"]);
  const hasPopup = text(popup["title"]) !== "";
  const button = text(screen["button"]);
  const body = text(screen["body"]);
  const fields = readList(screen["fields"]);
  const secretIndex = fields.findIndex((rawField) => readRecord(rawField)["secret"] === true);
  // Ring the scam pop-up if there is one, else the secret field, else the button, else the address bar.
  const rukoPart = hasPopup ? "popup" : secretIndex >= 0 ? "secret" : button !== "" ? "button" : "address";
  const rukoOn = (part: string) => (part === rukoPart ? RUKO_TARGET_PROPS : {});
  return (
    <div className={`sim browser${hasPopup ? " has-popup" : ""}`} data-testid="sim-browser">
      <div className="browser-bar">
        <div className="address" data-testid="browser-url" {...rukoOn("address")}>
          <span className={`lock ${secure ? "secure" : "insecure"}`} data-testid="browser-lock" data-secure={String(secure)} role="img" aria-label={secure ? translate("browserSecure") : translate("browserNotSecure")}>
            <Icon name={secure ? "lock" : "warning"} size={1} />
          </span>{" "}
          {url}
        </div>
      </div>
      <div className="browser-page">
        <h3>{text(screen["title"])}</h3>
        {body !== "" && (
          <p className="page-body" data-testid="browser-body">
            {body}
          </p>
        )}
        {fields.map((rawField, index) => {
          const field = readRecord(rawField);
          const secret = field["secret"] === true;
          const value = readText(field["value"]);
          return (
            <div key={index} className="page-field" {...(index === secretIndex ? rukoOn("secret") : {})}>
              <span className="page-label">{text(field["label"])}</span>
              <span className="page-input" data-testid="browser-field">
                {secret ? (value === "" ? translate("secretField") : "•".repeat(Math.min(value.length, HIDDEN_DOTS_MAX))) : value}
              </span>
            </div>
          );
        })}
        {button !== "" && (
          <FakeButton tone="primary" testId="browser-button" rukoTarget={rukoPart === "button"}>
            {button}
          </FakeButton>
        )}
      </div>
      {hasPopup && (
        <div className="scam-popup" data-testid="browser-popup" role="img" aria-label={translate("popupWarningLabel")} {...rukoOn("popup")}>
          <div className="scam-popup-title">
            <Icon name="warning" /> {text(popup["title"])}
          </div>
          <p className="scam-popup-body">{text(popup["body"])}</p>
          {readText(popup["phone"]) !== "" && (
            <p className="scam-popup-phone" data-testid="popup-phone">
              <Icon name="phone" /> {readText(popup["phone"])}
            </p>
          )}
          <FakeButton tone="danger" testId="popup-button">
            {text(popup["button"])}
          </FakeButton>
        </div>
      )}
    </div>
  );
}
