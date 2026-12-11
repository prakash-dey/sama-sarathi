import type { MascotMood } from "../lib/mascot-mood";

/** The dome is a 300 x 210 box with elliptical top corners; every other shape is placed inside it. */
const DOME_PATH = "M0 210 L0 88.2 A150 88.2 0 0 1 300 88.2 L300 210 Z";

/** The mouth is a U-shaped stroke; each mood picks one of these shapes. */
const MOUTH_SMILE = "M134 56 L134 61.5 Q134 67 139.5 67 L152.5 67 Q158 67 158 61.5 L158 56";
const MOUTH_SMALL = "M139 58 L139 60.6 Q139 63 143.5 63 L148.5 63 Q153 63 153 60.6 L153 58";
const MOUTH_FLAT = "M135 63.5 L135 63.5 Q135 63.5 140 63.5 L152 63.5 Q157 63.5 157 63.5 L157 63.5";
const MOUTH_WIDE = "M130 54 L130 62 Q130 70 139 70 L153 70 Q162 70 162 62 L162 54";

export const MOOD_MOUTHS: Record<MascotMood, string> = {
  idle: MOUTH_SMILE,
  listening: MOUTH_SMALL,
  thinking: MOUTH_FLAT,
  speaking: MOUTH_WIDE,
  celebrating: MOUTH_WIDE,
  concerned: MOUTH_SMALL,
  sleeping: MOUTH_SMALL,
};

const EYE_CENTRES_X = [122.5, 170.5] as const;
const EYE_Y = 38.5;
const EYE_RADIUS = 6.5;
const GLINT_RADIUS = 2.5;
const GLINT_OFFSET = { x: 2, y: -2.5 } as const;

/** Where the celebration sparkles fly to, relative to the dome's top (x, y offsets in px). */
const SPARKLE_OFFSETS = [
  { x: -58, y: -74 },
  { x: 62, y: -82 },
  { x: -86, y: -22 },
  { x: 88, y: -30 },
  { x: 2, y: -108 },
] as const;
const LISTENING_RING_COUNT = 3;

interface MascotProps {
  mood: MascotMood;
  className?: string;
}

/**
 * Saarthi: a friendly purple dome with two ears, two eyes and a small mouth. Pure SVG, no external art.
 * All motion lives in mascot.css, keyed on `data-mood`, and is switched off by prefers-reduced-motion.
 */
export function Mascot({ mood, className }: MascotProps) {
  return (
    <div className={`mascot${className ? ` ${className}` : ""}`} data-testid="mascot" data-mood={mood}>
      <svg viewBox="-24 -46 348 282" aria-hidden="true" focusable="false">
        <defs>
          <radialGradient id="mascot-halo" cx="50%" cy="56%" r="52%">
            <stop offset="0%" className="mascot-halo-core" />
            <stop offset="58%" className="mascot-halo-mid" />
            <stop offset="100%" className="mascot-halo-edge" />
          </radialGradient>
        </defs>
        <ellipse className="mascot-halo" cx="150" cy="120" rx="168" ry="140" fill="url(#mascot-halo)" />
        {Array.from({ length: LISTENING_RING_COUNT }, (_unused, ringIndex) => (
          <ellipse key={ringIndex} className="mascot-ring" cx="150" cy="150" rx="140" ry="112" fill="none" />
        ))}
        <g className="mascot-body">
          <g className="mascot-ears">
            <rect className="mascot-ear" x="110" y="-20" width="18" height="34" rx="9" transform="rotate(-14 119 14)" />
            <rect className="mascot-ear" x="164" y="-18" width="18" height="32" rx="9" transform="rotate(12 173 14)" />
          </g>
          <path className="mascot-dome" d={DOME_PATH} />
          <g className="mascot-face">
            {EYE_CENTRES_X.map((centreX) => (
              <g key={centreX} className="mascot-eye">
                <circle className="mascot-eye-ball" cx={centreX} cy={EYE_Y} r={EYE_RADIUS} />
                <circle className="mascot-eye-glint" cx={centreX + GLINT_OFFSET.x} cy={EYE_Y + GLINT_OFFSET.y} r={GLINT_RADIUS} />
              </g>
            ))}
            {/* flat bars replace the eyes while thinking */}
            <g className="mascot-bars">
              <rect x="114" y="36" width="17" height="5" rx="2.5" />
              <rect x="162" y="36" width="17" height="5" rx="2.5" />
            </g>
            <path className="mascot-mouth" d={MOOD_MOUTHS[mood]} fill="none" strokeWidth="3" strokeLinecap="round" />
          </g>
        </g>
        <ellipse className="mascot-shadow" cx="150" cy="216" rx="104" ry="11" />
        {SPARKLE_OFFSETS.map((offset, sparkleIndex) => (
          <circle
            key={sparkleIndex}
            className="mascot-spark"
            cx="150"
            cy="40"
            r={sparkleIndex % 2 === 0 ? 7 : 5}
            style={{ "--spark-x": `${offset.x}px`, "--spark-y": `${offset.y}px` } as React.CSSProperties}
          />
        ))}
      </svg>
    </div>
  );
}
