import { useApp } from "../app-context";
import { useMascotState } from "../lib/mascot-context";
import { resolveMascotMood } from "../lib/mascot-mood";
import { useT } from "../ui-strings";
import { Icon } from "./icons";
import { Mascot } from "./Mascot";
import { TalkButton } from "./TalkButton";

/** Saarthi + speech bubble. Always visible (docked right on wide screens, bottom strip on narrow). */
export function Saarthi() {
  const { caption, speaking, replay, lang } = useApp();
  const { screenMood, listening } = useMascotState();
  const translate = useT();
  const text = caption?.text ?? "";
  const mood = resolveMascotMood({ screenMood, listening, speaking });
  return (
    <aside className="saarthi-dock" aria-label={translate("saarthiSays")}>
      <div className="saarthi-bubble" data-testid="saarthi-bubble" lang={caption?.lang ?? lang}>
        <p className="saarthi-caption" data-testid="saarthi-caption" aria-live="polite">
          {text}
        </p>
        <button type="button" className="btn icon-btn replay-btn" data-testid="replay" aria-label={translate("replay")} title={translate("replay")} onClick={replay}>
          <Icon name="replay" size={1.2} />
        </button>
      </div>
      <Mascot mood={mood} className="saarthi-mascot" />
      <TalkButton />
    </aside>
  );
}
