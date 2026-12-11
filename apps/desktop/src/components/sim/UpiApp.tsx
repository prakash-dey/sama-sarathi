import { RUKO_TARGET_PROPS } from "../../lib/shell-apps";
import { useT, type UiKey } from "../../ui-strings";
import { Icon } from "../icons";
import { readText } from "../../lib/screen-props";
import { FakeButton, useScreenText, type SimAppProps } from "./shared";

const PIN_PAD_KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "⌫"] as const;
const PIN_DOT_COUNT = 4;

/** A UPI payment app in generic styling (no real brand). Shows a collect request or a pay screen. */
export function UpiApp({ screen }: SimAppProps) {
  const translate = useT();
  const text = useScreenText();
  const collect = readText(screen["requestType"]) === "collect";
  const payee = text(screen["payee"]);
  const note = text(screen["note"]);
  const pinPrompt = screen["pinPrompt"] === true;
  // Ring the PIN pad when it is up, else the approve/decline buttons of a request, else the amount.
  const rukoPart = pinPrompt ? "pin" : collect ? "actions" : "amount";
  const rukoOn = (part: string) => (part === rukoPart ? RUKO_TARGET_PROPS : {});
  const headline: UiKey = collect ? "upiRequestFrom" : "upiSendTo";
  return (
    <div className="sim upi" data-testid="sim-upi" data-request-type={collect ? "collect" : "pay"}>
      <div className="upi-bar">
        <Icon name="card" /> {collect ? translate("upiRequestTitle") : translate("upiSendTitle")}
      </div>
      <div className="upi-card">
        <p className={`upi-headline${collect ? " collect" : ""}`} data-testid="upi-headline">
          {translate(headline, { payee })}
        </p>
        <p className="upi-payee">
          <strong data-testid="upi-payee">{payee}</strong>
          <span className="upi-id" data-testid="upi-payee-id">
            {readText(screen["payeeId"])}
          </span>
        </p>
        <p className="upi-amount" data-testid="upi-amount" {...rukoOn("amount")}>
          ₹{readText(screen["amount"])}
        </p>
        {note !== "" && <p className="upi-note">{note}</p>}
        {collect && (
          <div className="upi-actions" {...rukoOn("actions")}>
            <FakeButton tone="primary">{translate("upiApprove")}</FakeButton>
            <FakeButton>{translate("upiDecline")}</FakeButton>
          </div>
        )}
      </div>
      {pinPrompt && (
        <div className="upi-pin" data-testid="upi-pin-pad" {...rukoOn("pin")}>
          <p className="upi-pin-title">{translate("upiPinTitle")}</p>
          <div className="pin-dots" aria-hidden="true">
            {Array.from({ length: PIN_DOT_COUNT }, (_unused, index) => (
              <span key={index} className="pin-dot" />
            ))}
          </div>
          <div className="pin-pad" role="img" aria-label={translate("upiPinPad")}>
            {PIN_PAD_KEYS.map((key, index) => (
              <span key={index} className={`pin-key${key === "" ? " blank" : ""}`}>
                {key}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
