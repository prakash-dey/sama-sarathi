import { MOOD_MOUTHS } from "../lib/mascot-shapes";
import type { MascotMood } from "../lib/mascot-mood";

/** The dome is a 300 x 210 box with elliptical top corners; every other shape is placed inside it. */
const DOME_PATH = "M0 210 L0 88.2 A150 88.2 0 0 1 300 88.2 L300 210 Z";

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
      <svg viewBox="-24 -30 348 262" aria-hidden="true" focusable="false">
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
            {/* worried brows, raised at the inner ends, only while concerned */}
            <path className="mascot-brows" d="M113 29 L130 23 M180 29 L163 23" fill="none" strokeWidth="3.5" strokeLinecap="round" />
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
