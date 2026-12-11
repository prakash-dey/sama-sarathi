import { RUKO_TARGET_PROPS, SHELL_CLOCK_TEXT } from "../../lib/shell-apps";
import { useT } from "../../ui-strings";
import { Icon } from "../icons";
import { ShellTaskbar } from "../SimShell";
import { readList, readRecord, readText } from "../../lib/screen-props";
import { useScreenText, type SimAppProps } from "./shared";

const PLAIN_WALLPAPER = "plain";
const LOCK_CLOCK = SHELL_CLOCK_TEXT;

/** A Windows-like desktop for the capstone: wallpaper, window titles, a notification toast, a lock screen. */
export function DesktopApp({ screen }: SimAppProps) {
  const translate = useT();
  const text = useScreenText();
  const notification = readRecord(screen["notification"]);
  const hasNotification = text(notification["title"]) !== "";
  const wallpaper = readText(screen["wallpaper"]) === PLAIN_WALLPAPER ? "plain" : "default";
  const windows = readList(screen["windows"]);
  const locked = screen["lockScreen"] === true;
  // Ring the notification if there is one, else the lock screen, else the front window; with none of those the whole desktop.
  const rukoPart = hasNotification ? "notification" : locked ? "lock" : "window";
  const rukoOn = (part: string, index = 0) => (part === rukoPart && index === 0 ? RUKO_TARGET_PROPS : {});
  return (
    <div className={`sim desk wallpaper-${wallpaper}`} data-testid="sim-desktop">
      <div className="desk-stage">
        {windows.map((rawWindow, index) => (
          <div key={index} className="desk-window" data-testid="desktop-window" {...rukoOn("window", index)} style={{ left: `${1 + index * 2}rem`, top: `${1 + index * 1.6}rem` }}>
            <div className="desk-window-title">{text(readRecord(rawWindow)["title"])}</div>
            <div className="desk-window-body" aria-hidden="true" />
          </div>
        ))}
        {hasNotification && (
          <div className="desk-toast" data-testid="desktop-notification" role="status" aria-label={translate("desktopNotification")} {...rukoOn("notification")}>
            <small className="desk-toast-app">{text(notification["app"])}</small>
            <strong>{text(notification["title"])}</strong>
            <p>{text(notification["body"])}</p>
          </div>
        )}
        {locked && (
          <div className="desk-lock" data-testid="desktop-lock" {...rukoOn("lock")}>
            <span className="lock-clock">{LOCK_CLOCK}</span>
            <span className="lock-icon">
              <Icon name="lock" size={2} />
            </span>
            <span>{translate("desktopLocked")}</span>
          </div>
        )}
      </div>
      <ShellTaskbar activeApp={null} />
    </div>
  );
}
