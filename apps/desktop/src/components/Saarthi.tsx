import { useApp } from "../app-context";
import { useT } from "../ui-strings";
import { TalkButton } from "./TalkButton";

/** Saarthi: an original, simple, friendly character (female). Pure SVG, no external art. */
export function SaarthiFace({ speaking }: { speaking: boolean }) {
  return (
    <svg className={`saarthi-svg${speaking ? " is-speaking" : ""}`} viewBox="0 0 120 150" role="img" aria-hidden="true" focusable="false">
      {/* kurta */}
      <path d="M8 150 C8 114 32 100 60 100 C88 100 112 114 112 150 Z" fill="#0f8b8d" />
      <path d="M42 102 C52 118 68 118 78 102 L84 150 L36 150 Z" fill="#12a5a7" />
      {/* dupatta */}
      <path d="M30 104 C44 128 70 138 100 128 L104 140 C70 152 38 142 22 112 Z" fill="#f59e0b" />
      <circle cx="40" cy="120" r="2.4" fill="#fff6e8" />
      <circle cx="58" cy="130" r="2.4" fill="#fff6e8" />
      <circle cx="78" cy="133" r="2.4" fill="#fff6e8" />
      {/* neck */}
      <rect x="51" y="84" width="18" height="20" rx="7" fill="#c98a5e" />
      {/* hair back + braid */}
      <ellipse cx="60" cy="54" rx="38" ry="40" fill="#2b1b17" />
      <path d="M93 62 C106 76 102 94 94 108" stroke="#2b1b17" strokeWidth="11" fill="none" strokeLinecap="round" />
      <circle cx="94" cy="110" r="5.5" fill="#e63946" />
      {/* face */}
      <ellipse cx="60" cy="60" rx="30" ry="32" fill="#e3a779" />
      <ellipse cx="30.5" cy="62" rx="4" ry="6" fill="#e3a779" />
      <ellipse cx="89.5" cy="62" rx="4" ry="6" fill="#e3a779" />
      {/* fringe with centre parting */}
      <path d="M29 56 C29 32 46 24 61 26 C60 38 48 50 29 56 Z" fill="#2b1b17" />
      <path d="M61 26 C78 25 91 38 91 56 C76 50 63 38 61 26 Z" fill="#2b1b17" />
      {/* flower clip */}
      <g transform="translate(80 34)">
        <circle cx="0" cy="-5" r="4" fill="#ff8fab" />
        <circle cx="5" cy="0" r="4" fill="#ff8fab" />
        <circle cx="0" cy="5" r="4" fill="#ff8fab" />
        <circle cx="-5" cy="0" r="4" fill="#ff8fab" />
        <circle cx="0" cy="0" r="3" fill="#ffd166" />
      </g>
      {/* eyes */}
      <g className="saarthi-eyes">
        <ellipse cx="48" cy="62" rx="3.8" ry="4.8" fill="#2b1b17" />
        <ellipse cx="72" cy="62" rx="3.8" ry="4.8" fill="#2b1b17" />
        <circle cx="49.4" cy="60.4" r="1.3" fill="#fff" />
        <circle cx="73.4" cy="60.4" r="1.3" fill="#fff" />
      </g>
      <path d="M42 53 Q48 49 54 53 M66 53 Q72 49 78 53" stroke="#2b1b17" strokeWidth="2" fill="none" strokeLinecap="round" />
      {/* bindi + cheeks */}
      <circle cx="60" cy="46" r="2.3" fill="#d62839" />
      <circle cx="40" cy="73" r="5" fill="#f08a7a" opacity="0.55" />
      <circle cx="80" cy="73" r="5" fill="#f08a7a" opacity="0.55" />
      {/* mouth */}
      {speaking ? (
        <ellipse className="saarthi-mouth" cx="60" cy="78" rx="6" ry="4.5" fill="#7a2e2e" />
      ) : (
        <path d="M50 75 Q60 85 70 75" stroke="#7a2e2e" strokeWidth="2.6" fill="none" strokeLinecap="round" />
      )}
    </svg>
  );
}

/** Saarthi + speech bubble. Always visible (docked right on wide screens, bottom strip on narrow). */
export function Saarthi() {
  const { caption, speaking, replay, lang } = useApp();
  const translate = useT();
  const text = caption?.text ?? "";
  return (
    <aside className="saarthi-dock" aria-label={translate("saarthiSays")}>
      <div className="saarthi-bubble" data-testid="saarthi-bubble" lang={caption?.lang ?? lang}>
        <p className="saarthi-caption" data-testid="saarthi-caption" aria-live="polite">
          {text}
        </p>
        <button type="button" className="btn icon-btn replay-btn" data-testid="replay" aria-label={translate("replay")} title={translate("replay")} onClick={replay}>
          <span aria-hidden="true">🔁</span>
        </button>
      </div>
      <SaarthiFace speaking={speaking} />
      <TalkButton />
    </aside>
  );
}
