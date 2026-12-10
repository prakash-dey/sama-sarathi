import type { ReactNode } from "react";
import { AVATAR_IDS, type AvatarId } from "../config";

/** Eight bundled, original avatar pictures. Simple shapes and animals, inline SVG. */
const FACE = "#2b2118";

const ART: Record<AvatarId, { bg: string; art: ReactNode; label: string }> = {
  cat: {
    bg: "#ffd8a8",
    label: "Cat",
    art: (
      <>
        <path d="M14 30 L18 8 L32 22 Z M66 30 L62 8 L48 22 Z" fill="#f08c3c" />
        <circle cx="40" cy="42" r="24" fill="#f08c3c" />
        <circle cx="31" cy="39" r="3.2" fill={FACE} />
        <circle cx="49" cy="39" r="3.2" fill={FACE} />
        <path d="M37 47 L43 47 L40 51 Z" fill="#e63946" />
        <path d="M32 54 Q40 60 48 54" stroke={FACE} strokeWidth="2" fill="none" strokeLinecap="round" />
        <path d="M12 44 L26 46 M12 52 L26 50 M68 44 L54 46 M68 52 L54 50" stroke={FACE} strokeWidth="1.5" strokeLinecap="round" />
      </>
    ),
  },
  owl: {
    bg: "#d0ebff",
    label: "Owl",
    art: (
      <>
        <ellipse cx="40" cy="44" rx="22" ry="26" fill="#8d6e53" />
        <path d="M22 24 L20 12 L34 20 Z M58 24 L60 12 L46 20 Z" fill="#8d6e53" />
        <circle cx="31" cy="38" r="10" fill="#fff6e8" />
        <circle cx="49" cy="38" r="10" fill="#fff6e8" />
        <circle cx="31" cy="38" r="4.5" fill={FACE} />
        <circle cx="49" cy="38" r="4.5" fill={FACE} />
        <path d="M36 48 L44 48 L40 56 Z" fill="#f59e0b" />
        <path d="M28 64 Q40 72 52 64" stroke="#6b4f3a" strokeWidth="3" fill="none" strokeLinecap="round" />
      </>
    ),
  },
  elephant: {
    bg: "#e5dbff",
    label: "Elephant",
    art: (
      <>
        <circle cx="16" cy="38" r="13" fill="#9aa5b1" />
        <circle cx="64" cy="38" r="13" fill="#9aa5b1" />
        <circle cx="40" cy="38" r="23" fill="#b4bec9" />
        <path d="M34 50 Q34 70 44 70 Q50 70 50 64" stroke="#b4bec9" strokeWidth="9" fill="none" strokeLinecap="round" />
        <circle cx="31" cy="34" r="3.2" fill={FACE} />
        <circle cx="49" cy="34" r="3.2" fill={FACE} />
      </>
    ),
  },
  fish: {
    bg: "#c5f6fa",
    label: "Fish",
    art: (
      <>
        <path d="M60 40 L76 26 L76 54 Z" fill="#ff922b" />
        <ellipse cx="38" cy="40" rx="26" ry="19" fill="#ff922b" />
        <path d="M30 22 Q40 14 48 24 Z" fill="#f76707" />
        <circle cx="25" cy="36" r="4" fill="#fff" />
        <circle cx="25" cy="36" r="2" fill={FACE} />
        <path d="M18 46 Q24 50 30 46" stroke={FACE} strokeWidth="2" fill="none" strokeLinecap="round" />
        <path d="M42 28 Q46 40 42 52 M52 30 Q55 40 52 50" stroke="#f76707" strokeWidth="2" fill="none" />
      </>
    ),
  },
  sun: {
    bg: "#fff3bf",
    label: "Sun",
    art: (
      <>
        <g stroke="#f59e0b" strokeWidth="5" strokeLinecap="round">
          <path d="M40 6 V16 M40 64 V74 M6 40 H16 M64 40 H74 M16 16 L23 23 M57 57 L64 64 M64 16 L57 23 M23 57 L16 64" />
        </g>
        <circle cx="40" cy="40" r="19" fill="#fcc419" />
        <circle cx="33" cy="37" r="2.6" fill={FACE} />
        <circle cx="47" cy="37" r="2.6" fill={FACE} />
        <path d="M32 45 Q40 53 48 45" stroke={FACE} strokeWidth="2.2" fill="none" strokeLinecap="round" />
      </>
    ),
  },
  flower: {
    bg: "#d3f9d8",
    label: "Flower",
    art: (
      <>
        <path d="M40 46 V74" stroke="#2f9e44" strokeWidth="5" strokeLinecap="round" />
        <path d="M40 64 Q56 56 60 66 Q50 72 40 64 Z" fill="#40c057" />
        <g fill="#f783ac">
          <circle cx="40" cy="14" r="11" />
          <circle cx="62" cy="30" r="11" />
          <circle cx="18" cy="30" r="11" />
          <circle cx="53" cy="48" r="11" />
          <circle cx="27" cy="48" r="11" />
        </g>
        <circle cx="40" cy="36" r="10" fill="#ffd43b" />
      </>
    ),
  },
  star: {
    bg: "#ffe3e3",
    label: "Star",
    art: (
      <>
        <path d="M40 8 L48 29 L70 30 L53 44 L59 66 L40 53 L21 66 L27 44 L10 30 L32 29 Z" fill="#fab005" stroke="#f08c00" strokeWidth="2" strokeLinejoin="round" />
        <circle cx="34" cy="38" r="2.6" fill={FACE} />
        <circle cx="46" cy="38" r="2.6" fill={FACE} />
        <path d="M34 46 Q40 51 46 46" stroke={FACE} strokeWidth="2" fill="none" strokeLinecap="round" />
      </>
    ),
  },
  boat: {
    bg: "#bac8ff",
    label: "Boat",
    art: (
      <>
        <path d="M38 10 V50 M38 12 L66 44 H38 Z" fill="#fff6e8" stroke="#495057" strokeWidth="2" strokeLinejoin="round" />
        <path d="M34 20 L14 44 H34 Z" fill="#ff8787" />
        <path d="M10 52 H70 L62 66 H18 Z" fill="#e8590c" />
        <path d="M4 70 Q14 64 24 70 T44 70 T64 70 T80 70" stroke="#4dabf7" strokeWidth="3.5" fill="none" strokeLinecap="round" />
      </>
    ),
  },
};

function isAvatarId(id: string): id is AvatarId {
  return (AVATAR_IDS as readonly string[]).includes(id);
}

export function Avatar({ id, size = 72 }: { id: string; size?: number }) {
  const art = ART[isAvatarId(id) ? id : "sun"];
  return (
    <svg className="avatar" width={size} height={size} viewBox="0 0 80 80" role="img" aria-label={art.label}>
      <circle cx="40" cy="40" r="40" fill={art.bg} />
      {art.art}
    </svg>
  );
}
