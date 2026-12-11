import { expect, test } from "@playwright/test";
import { DEFAULT_LANG } from "@saarthi/core";
import { scenarios } from "@saarthi/content";
import { completeFirstRun, content, expectCaption, openApp } from "./helpers";

test("a learner created with the default language (Hinglish) sees the Hinglish story captions", async ({ page }) => {
  expect(DEFAULT_LANG).toBe("hinglish");
  await openApp(page);
  await completeFirstRun(page, { name: "Asha", language: DEFAULT_LANG });
  await expect(page.locator("html")).toHaveAttribute("lang", "hi-Latn");

  // First-run lands in the first story; its opening line is the start node.
  const scenario = scenarios[0];
  if (!scenario) throw new Error("no scenarios");
  const firstNode = scenario.nodes[scenario.start];
  if (!firstNode?.say.hinglish) throw new Error("the first story node has no Hinglish text");
  await expectCaption(page, content(firstNode.say, DEFAULT_LANG));
  expect(firstNode.say.hinglish).not.toBe(firstNode.say.en);
});
