import type { GuideLexicon, HinglishSpeechLexicon, MatcherLexicon, Quiz, Scenario, TaskDef } from "@saarthi/core";
import { loadGuideLexicon, loadHinglishSpeechLexicon, loadMatcherLexicon, loadPracticeSupport, loadQuiz, loadScenario, loadTask } from "./validate.ts";
import type { PracticeSupport } from "./validate.ts";

import s01 from "../scenarios/s01-strong-password.json";
import s02 from "../scenarios/s02-lock-shared-laptop.json";
import s03 from "../scenarios/s03-free-app-download.json";
import s04 from "../scenarios/s04-pen-drive.json";
import s05 from "../scenarios/s05-fake-virus-popup.json";
import s06 from "../scenarios/s06-bank-otp.json";
import s07 from "../scenarios/s07-phishing-email.json";
import s08 from "../scenarios/s08-fake-job-fee.json";
import s09 from "../scenarios/s09-upi-collect-refund.json";
import s10 from "../scenarios/s10-photos-location.json";
import s11 from "../scenarios/s11-stranger-details.json";
import s12 from "../scenarios/s12-what-ai-is.json";
import s13 from "../scenarios/s13-ai-wrong-answer.json";
import s14 from "../scenarios/s14-private-data-chatbot.json";
import s15 from "../scenarios/s15-deepfake-relative.json";
import s16 from "../scenarios/s16-ai-cv-honest.json";
import s17 from "../scenarios/s17-capstone-mixed-day.json";
import appsInstallFromStore from "../tasks/apps.install-from-store.json";
import appsOpenCalculator from "../tasks/apps.open-calculator.json";
import appsOpenPaint from "../tasks/apps.open-paint.json";
import documentsOpenNotepad from "../tasks/documents.open-notepad.json";
import documentsOpenSavedDocument from "../tasks/documents.open-saved-document.json";
import documentsOpenWord from "../tasks/documents.open-word.json";
import documentsPrintDocument from "../tasks/documents.print-document.json";
import documentsSaveWordDocument from "../tasks/documents.save-word-document.json";
import documentsWriteNoteSave from "../tasks/documents.write-note-save.json";
import filesCopyFile from "../tasks/files.copy-file.json";
import filesCreateFolder from "../tasks/files.create-folder.json";
import filesDeleteFile from "../tasks/files.delete-file.json";
import filesMoveFile from "../tasks/files.move-file.json";
import filesOpenDocumentsFolder from "../tasks/files.open-documents-folder.json";
import filesOpenDownloadsFolder from "../tasks/files.open-downloads-folder.json";
import filesRenameFile from "../tasks/files.rename-file.json";
import filesRestoreDeletedFile from "../tasks/files.restore-deleted-file.json";
import internetBookmarkPage from "../tasks/internet.bookmark-page.json";
import internetCheckPadlock from "../tasks/internet.check-padlock.json";
import internetDownloadFile from "../tasks/internet.download-file.json";
import internetOpenBrowser from "../tasks/internet.open-browser.json";
import internetOpenNewTab from "../tasks/internet.open-new-tab.json";
import internetOpenWebsite from "../tasks/internet.open-website.json";
import internetSearchWeb from "../tasks/internet.search-web.json";
import internetSignInAccount from "../tasks/internet.sign-in-account.json";
import settingsChangePassword from "../tasks/settings.change-password.json";
import settingsConnectWifi from "../tasks/settings.connect-wifi.json";
import settingsMuteSound from "../tasks/settings.mute-sound.json";
import settingsUnmuteSound from "../tasks/settings.unmute-sound.json";
import settingsVolumeUp from "../tasks/settings.volume-up.json";
import practiceSupportJson from "../tasks/practice-support.json";
import quizJson from "../quiz/pre-post.json";
import guideLexiconJson from "../lexicon/guide.json";
import matcherLexiconJson from "../lexicon/matcher.json";
import hinglishSpeechLexiconJson from "../lexicon/hinglish-speech.json";

export { loadScenario, loadTask, loadGuideLexicon, loadHinglishSpeechLexicon, loadMatcherLexicon, loadQuiz, loadPracticeSupport, ContentError } from "./validate.ts";
export type { PracticeSupport } from "./validate.ts";

/** All shipped scenarios, sorted by curriculum number. Validated at load time. */
export const scenarios: Scenario[] = [s01, s02, s03, s04, s05, s06, s07, s08, s09, s10, s11, s12, s13, s14, s15, s16, s17]
  .map((json) => loadScenario(json))
  .sort((first, second) => first.number - second.number);

/** All shipped tasks. Validated at load time. */
export const tasks: TaskDef[] = [
  appsInstallFromStore,
  appsOpenCalculator,
  appsOpenPaint,
  documentsOpenNotepad,
  documentsOpenSavedDocument,
  documentsOpenWord,
  documentsPrintDocument,
  documentsSaveWordDocument,
  documentsWriteNoteSave,
  filesCopyFile,
  filesCreateFolder,
  filesDeleteFile,
  filesMoveFile,
  filesOpenDocumentsFolder,
  filesOpenDownloadsFolder,
  filesRenameFile,
  filesRestoreDeletedFile,
  internetBookmarkPage,
  internetCheckPadlock,
  internetDownloadFile,
  internetOpenBrowser,
  internetOpenNewTab,
  internetOpenWebsite,
  internetSearchWeb,
  internetSignInAccount,
  settingsChangePassword,
  settingsConnectWifi,
  settingsMuteSound,
  settingsUnmuteSound,
  settingsVolumeUp,
].map((json) => loadTask(json));

/** Tasks the in-app practice desktop can run (it simulates only part of Windows). Every id is a real task. */
export const practiceSupport: PracticeSupport = loadPracticeSupport(practiceSupportJson, tasks.map((task) => task.id));

/** The 10-question pre/post check. Validated at load time. */
export const quiz: Quiz = loadQuiz(quizJson);

/** Language data for the task guide (place/item names, off-track sentence). Validated at load time. */
export const guideLexicon: GuideLexicon = loadGuideLexicon(guideLexiconJson);

/** Language data for the task matcher (stopwords, synonyms, thresholds). Validated at load time. */
export const matcherLexicon: MatcherLexicon = loadMatcherLexicon(matcherLexiconJson);

/** Latin-to-Devanagari word list for speaking Hinglish with the Hindi voice. Validated at load time. */
export const hinglishSpeechLexicon: HinglishSpeechLexicon = loadHinglishSpeechLexicon(hinglishSpeechLexiconJson);
