/**
 * Lexicon fixtures for core tests only. Core must not import @saarthi/content, so tests
 * carry a small self-contained copy of the language data the engines are given.
 */
import type { GuideLexicon, MatcherLexicon } from "./types";

export const testGuideLexicon: GuideLexicon = {
  places: {
    documents: { en: "Documents", hi: "डॉक्यूमेंट्स" },
    desktop: { en: "Desktop", hi: "डेस्कटॉप" },
    downloads: { en: "Downloads", hi: "डाउनलोड्स" },
    pictures: { en: "Pictures", hi: "पिक्चर्स" },
    home: { en: "your home folder", hi: "होम फ़ोल्डर" },
    other: { en: "another place", hi: "किसी और जगह" },
  },
  itemTypes: {
    file: { en: "file", hi: "फ़ाइल" },
    folder: { en: "folder", hi: "फ़ोल्डर" },
  },
  offTrackCreated: {
    en: 'Your ${itemType} "${name}" was made in ${wrongPlace} instead of ${rightPlace}. Let\'s move it — or try again in ${rightPlace}.',
    hi: 'आपका ${itemType} "${name}" ${rightPlace} की जगह ${wrongPlace} में बन गया है। चलिए इसे ${rightPlace} में ले चलें, या ${rightPlace} में फिर से बनाइए।',
  },
};

export const testMatcherLexicon: MatcherLexicon = {
  stopwords: ["how", "do", "i", "a", "the", "to", "can", "you", "please", "me", "my", "kaise", "karu", "hai", "ka", "ki", "ke", "कैसे", "करें", "है", "का", "की", "के", "मुझे"],
  synonyms: {
    "फोल्डर": "folder",
    "फाइल": "file",
    make: "create",
    new: "create",
    banao: "create",
    banaye: "create",
    "बनाओ": "create",
    "बनाएं": "create",
    "नाम": "name",
    naam: "name",
  },
  minScore: 0.5,
  maxResults: 3,
};
