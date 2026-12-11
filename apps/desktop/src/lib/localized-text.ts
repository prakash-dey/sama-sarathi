import type { Lang, LocalizedText } from "@saarthi/core";

/** A LocalizedText with every language built by `build`, so a text assembled from parts never loses a language. */
export function buildLocalized(build: (lang: Lang) => string): LocalizedText {
  return { en: build("en"), hi: build("hi"), hinglish: build("hinglish") };
}
