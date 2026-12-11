import { useT } from "../../ui-strings";
import { readList, readRecord, readText } from "../../lib/screen-props";
import { useScreenText, type SimAppProps } from "./shared";

const PLAIN_WALLPAPER = "plain";
const LOCK_CLOCK = "10:30";

/** A Windows-like desktop for the capstone: wallpaper, window titles, a notification toast, a lock screen. */
export function DesktopApp({ screen }: SimAppProps) {
  const translate = useT();
  const text = useScreenText();
  const notification = readRecord(screen["notification"]);
  const hasNotification = text(notification["title"]) !== "";
  const wallpaper = readText(screen["wallpaper"]) === PLAIN_WALLPAPER ? "plain" : "default";
  const windows = readList(screen["windows"]);
  return (
    <div className={`sim desk wallpaper-${wallpaper}`} data-testid="sim-desktop">
      <div className="desk-stage">
        {windows.map((rawWindow, index) => (
          <div key={index} className="desk-window" data-testid="desktop-window" style={{ left: `${1 + index * 2}rem`, top: `${1 + index * 1.6}rem` }}>
            <div className="desk-window-title">{text(readRecord(rawWindow)["title"])}</div>
            <div className="desk-window-body" aria-hidden="true" />
          </div>
        ))}
        {hasNotification && (
          <div className="desk-toast" data-testid="desktop-notification" role="status" aria-label={translate("desktopNotification")}>
            <small className="desk-toast-app">{text(notification["app"])}</small>
            <strong>{text(notification["title"])}</strong>
            <p>{text(notification["body"])}</p>
          </div>
        )}
        {screen["lockScreen"] === true && (
          <div className="desk-lock" data-testid="desktop-lock">
            <span className="lock-clock">{LOCK_CLOCK}</span>
            <span className="lock-icon" aria-hidden="true">
              🔒
            </span>
            <span>{translate("desktopLocked")}</span>
          </div>
        )}
      </div>
      <div className="desk-taskbar" aria-hidden="true">
        <span className="desk-start" />
        <span className="desk-clock">{LOCK_CLOCK}</span>
      </div>
    </div>
  );
}
