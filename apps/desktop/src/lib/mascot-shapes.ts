import type { MascotMood } from "./mascot-mood";

/** The mouth is a U-shaped stroke; each mood picks one of these shapes. */
const MOUTH_SMILE = "M134 56 L134 61.5 Q134 67 139.5 67 L152.5 67 Q158 67 158 61.5 L158 56";
const MOUTH_SMALL = "M139 58 L139 60.6 Q139 63 143.5 63 L148.5 63 Q153 63 153 60.6 L153 58";
const MOUTH_FLAT = "M135 63.5 L135 63.5 Q135 63.5 140 63.5 L152 63.5 Q157 63.5 157 63.5 L157 63.5";
const MOUTH_FROWN = "M136 64 Q146 55 156 64";
const MOUTH_WIDE = "M130 54 L130 62 Q130 70 139 70 L153 70 Q162 70 162 62 L162 54";

export const MOOD_MOUTHS: Record<MascotMood, string> = {
  idle: MOUTH_SMILE,
  listening: MOUTH_SMALL,
  thinking: MOUTH_FLAT,
  speaking: MOUTH_WIDE,
  celebrating: MOUTH_WIDE,
  concerned: MOUTH_FROWN,
  sleeping: MOUTH_SMALL,
};
