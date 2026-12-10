import { isScenarioUnlocked, type LocalizedText, type ModuleId, type Scenario } from "@saarthi/core";

export interface CurriculumSlot {
  number: number;
  module: ModuleId;
  title: LocalizedText;
}

/** The PRD's 17 scenarios. Slots without shipped content show as "Coming soon". */
export const CURRICULUM: readonly CurriculumSlot[] = [
  { number: 1, module: "computer-basics", title: { en: "Creating a strong password", hi: "मज़बूत पासवर्ड बनाना" } },
  { number: 2, module: "computer-basics", title: { en: "Locking a shared laptop", hi: "साझा लैपटॉप को लॉक करना" } },
  { number: 3, module: "online-safety", title: { en: 'Downloading a "free" app', hi: '"मुफ़्त" ऐप डाउनलोड करना' } },
  { number: 4, module: "online-safety", title: { en: "Pen drive from a friend", hi: "दोस्त का पेन ड्राइव" } },
  { number: 5, module: "online-safety", title: { en: 'Fake "virus found" pop-up', hi: 'नकली "वायरस मिला" पॉप-अप' } },
  { number: 6, module: "online-safety", title: { en: 'OTP request from "the bank"', hi: '"बैंक" की तरफ़ से OTP की माँग' } },
  { number: 7, module: "online-safety", title: { en: "Phishing link in an email", hi: "ईमेल में धोखे वाला लिंक" } },
  { number: 8, module: "online-safety", title: { en: "Fake job offer with a fee", hi: "फ़ीस माँगने वाली नकली नौकरी" } },
  { number: 9, module: "online-safety", title: { en: 'UPI "collect" request posing as a refund', hi: 'रिफ़ंड बताकर UPI "कलेक्ट" रिक्वेस्ट' } },
  { number: 10, module: "online-safety", title: { en: "Sharing photos and location", hi: "फ़ोटो और लोकेशन साझा करना" } },
  { number: 11, module: "online-safety", title: { en: "A stranger asks for personal details", hi: "अजनबी निजी जानकारी माँगता है" } },
  { number: 12, module: "ai-wisely", title: { en: "What AI is and isn't", hi: "AI क्या है और क्या नहीं" } },
  { number: 13, module: "ai-wisely", title: { en: "AI gives a confident wrong answer", hi: "AI पूरे भरोसे से ग़लत जवाब देता है" } },
  { number: 14, module: "ai-wisely", title: { en: "Pasting private data into a chatbot", hi: "चैटबॉट में निजी जानकारी डालना" } },
  { number: 15, module: "ai-wisely", title: { en: "Deepfake voice or video of a relative", hi: "रिश्तेदार की नकली आवाज़ या वीडियो" } },
  { number: 16, module: "ai-wisely", title: { en: "Using AI to write a CV honestly", hi: "AI से ईमानदारी से CV लिखवाना" } },
  { number: 17, module: "capstone", title: { en: "A mixed day with three hidden risks", hi: "एक मिला-जुला दिन, तीन छिपे ख़तरे" } },
];

export const TOTAL_SCENARIOS = CURRICULUM.length;

/**
 * v1 dev unlock rule: missing-content numbers are pass-through. A scenario is
 * unlocked if every lower-numbered scenario WITH content is passed. Implemented by
 * renumbering the shipped scenarios 1..n and asking core's isScenarioUnlocked.
 */
export function unlockedIds(scenarios: Scenario[], passedIds: string[]): Set<string> {
  const ordered = [...scenarios].sort((first, second) => first.number - second.number);
  const dense = ordered.map((scenario, index) => ({ id: scenario.id, number: index + 1 }));
  return new Set(ordered.filter((scenario) => isScenarioUnlocked(dense, passedIds, scenario.id)).map((scenario) => scenario.id));
}
