import type { LocalizedText } from "@saarthi/core";
import { fillLocalized, localize } from "@saarthi/core";
import { useCallback } from "react";
import { useApp } from "../app-context";

/**
 * UI chrome for the facilitator side (set-up, learner table, updates, export, settings).
 * Kept apart from `ui-strings.ts` because facilitators and learners are different audiences;
 * same rules: every entry has English and Hindi (checked by facilitator-strings.test.ts).
 */
export const FACILITATOR_STRINGS = {
  teacher: { en: "Teacher", hi: "शिक्षक" },
  facilitatorTitle: { en: "Facilitator", hi: "सहायक (फैसिलिटेटर)" },
  leave: { en: "Leave", hi: "बाहर निकलें" },
  password: { en: "Password", hi: "पासवर्ड" },
  enter: { en: "Enter", hi: "अंदर जाएँ" },
  wrongPassword: { en: "That password is not right.", hi: "यह पासवर्ड सही नहीं है।" },
  passwordUnavailable: { en: "A password cannot be checked here (a secure window is needed).", hi: "यहाँ पासवर्ड जाँचा नहीं जा सकता (सुरक्षित विंडो चाहिए)।" },
  notSetUp: { en: "This centre is not set up yet. Let us set it up now.", hi: "यह केंद्र अभी सेट नहीं हुआ है। चलिए अभी सेट करें।" },
  saved: { en: "Saved", hi: "सेव हो गया" },
  back: { en: "Back", hi: "पीछे" },
  next: { en: "Next", hi: "आगे" },
  finish: { en: "Finish", hi: "पूरा करें" },
  yes: { en: "Yes", hi: "हाँ" },
  no: { en: "No", hi: "नहीं" },
  cancel: { en: "Cancel", hi: "रद्द करें" },

  setupTitle: { en: "Set up this centre", hi: "इस केंद्र को सेट करें" },
  setupIntro: { en: "This takes about two minutes. You only do it once.", hi: "इसमें लगभग दो मिनट लगते हैं। यह सिर्फ़ एक बार करना है।" },
  setupSay: { en: "Welcome. Let us set up this centre. First, choose a password that only you will know.", hi: "स्वागत है। चलिए इस केंद्र को सेट करें। पहले एक पासवर्ड चुनिए जो सिर्फ़ आपको पता हो।" },
  centreName: { en: "Centre name", hi: "केंद्र का नाम" },
  defaultLanguage: { en: "Default language", hi: "शुरुआती भाषा" },
  newPassword: { en: "Choose a password", hi: "पासवर्ड चुनिए" },
  repeatPassword: { en: "Type the password again", hi: "पासवर्ड फिर से लिखिए" },
  passwordTooShort: { en: "The password needs at least ${count} characters.", hi: "पासवर्ड में कम से कम ${count} अक्षर होने चाहिए।" },
  passwordsDiffer: { en: "The two passwords are not the same.", hi: "दोनों पासवर्ड एक जैसे नहीं हैं।" },
  centreNameMissing: { en: "Please type the centre's name.", hi: "कृपया केंद्र का नाम लिखिए।" },
  passwordWarning: { en: "Keep this password safe. If you forget it, the facilitator view cannot be opened.", hi: "यह पासवर्ड संभालकर रखिए। भूल गए तो फैसिलिटेटर व्यू नहीं खुलेगा।" },

  audioTitle: { en: "Check the speaker and microphone", hi: "स्पीकर और माइक्रोफ़ोन जाँचिए" },
  audioSpeakerStep: { en: "1. Speaker", hi: "1. स्पीकर" },
  audioPlay: { en: "Play a test phrase", hi: "जाँच का वाक्य सुनाएँ" },
  audioHeard: { en: "Did you hear it?", hi: "क्या आपने सुना?" },
  audioHeardYes: { en: "Yes, I heard it", hi: "हाँ, सुनाई दिया" },
  audioHeardNo: { en: "No, I did not hear it", hi: "नहीं, सुनाई नहीं दिया" },
  audioNoSound: { en: "Check that the volume is up and the speaker or headphones are plugged in, then play it again. You can finish set-up and fix this later.", hi: "देखिए आवाज़ बढ़ी हुई है और स्पीकर या हेडफ़ोन लगे हैं, फिर दोबारा सुनाइए। आप सेट-अप पूरा करके यह बाद में भी ठीक कर सकते हैं।" },
  audioMicStep: { en: "2. Microphone", hi: "2. माइक्रोफ़ोन" },
  audioMicHint: { en: "Press Record, say \"${phrase}\", then press Stop.", hi: "रिकॉर्ड दबाइए, \"${phrase}\" बोलिए, फिर रोकें दबाइए।" },
  audioRecord: { en: "Record", hi: "रिकॉर्ड करें" },
  audioStop: { en: "Stop", hi: "रोकें" },
  audioHeardYou: { en: "I heard: ${text}", hi: "मैंने सुना: ${text}" },
  audioHeardNothing: { en: "I did not understand anything. Try again, closer to the microphone.", hi: "मुझे कुछ समझ नहीं आया। माइक्रोफ़ोन के पास से फिर कोशिश कीजिए।" },
  audioMicSkipped: { en: "The microphone check is not available in this version. It will be added with voice input.", hi: "इस संस्करण में माइक्रोफ़ोन जाँच उपलब्ध नहीं है। आवाज़ से बोलने की सुविधा के साथ यह जुड़ेगी।" },
  audioMicError: { en: "The microphone could not be used.", hi: "माइक्रोफ़ोन इस्तेमाल नहीं हो पाया।" },
  setupDone: { en: "All set. This centre is ready.", hi: "सब तैयार है। यह केंद्र तैयार है।" },
  setupSaveError: { en: "Could not save the settings. Please try again.", hi: "सेटिंग सेव नहीं हो पाई। कृपया फिर कोशिश कीजिए।" },

  tabLearners: { en: "Learners", hi: "सीखने वाले" },
  tabUpdates: { en: "Updates", hi: "अपडेट" },
  tabExport: { en: "Export", hi: "एक्सपोर्ट" },
  tabSettings: { en: "Settings", hi: "सेटिंग" },
  colLearner: { en: "Learner", hi: "सीखने वाला" },
  colCode: { en: "Code", hi: "कोड" },
  colStories: { en: "Stories passed", hi: "पास की कहानियाँ" },
  colQuiz: { en: "Quiz before / after", hi: "क्विज़ पहले / बाद" },
  colTasks: { en: "Tasks learned", hi: "सीखे काम" },
  colLastActive: { en: "Last active", hi: "आख़िरी बार" },
  colConsent: { en: "Consent", hi: "सहमति" },
  neverActive: { en: "Not yet", hi: "अभी नहीं" },
  noLearners: { en: "No learners yet.", hi: "अभी कोई सीखने वाला नहीं है।" },
  quizNone: { en: "–", hi: "–" },
  quizScore: { en: "${score}/${total}", hi: "${score}/${total}" },
  consentYes: { en: "Recorded", hi: "दर्ज है" },
  consentNo: { en: "Not recorded", hi: "दर्ज नहीं" },
  openLearner: { en: "Open", hi: "खोलें" },
  stuckTitle: { en: "Where learners need help", hi: "जहाँ सीखने वालों को मदद चाहिए" },
  stuckNone: { en: "No one has needed help yet.", hi: "अभी तक किसी को मदद नहीं चाहिए पड़ी।" },
  stuckRow: { en: "${task}, step ${step}: ${count} times", hi: "${task}, चरण ${step}: ${count} बार" },

  detailProgress: { en: "Progress", hi: "प्रगति" },
  detailSkills: { en: "Skills", hi: "हुनर" },
  skillRow: { en: "${task}: done ${count} times", hi: "${task}: ${count} बार किया" },
  skillLearned: { en: "learned", hi: "सीख लिया" },
  detailNotShared: { en: "This learner has not agreed to share detailed activity. Only progress and skills are shown.", hi: "इस सीखने वाले ने विस्तृत गतिविधि साझा करने की अनुमति नहीं दी है। सिर्फ़ प्रगति और हुनर दिख रहे हैं।" },
  detailQuestions: { en: "Questions asked", hi: "पूछे गए सवाल" },
  detailNoQuestions: { en: "No questions yet.", hi: "अभी कोई सवाल नहीं।" },
  detailStruggles: { en: "Needed help with", hi: "इनमें मदद चाहिए थी" },
  detailStuck: { en: "Steps that needed help", hi: "जिन चरणों में मदद चाहिए थी" },
  recordConsent: { en: "The guardian has given consent", hi: "अभिभावक ने सहमति दी है" },
  consentRecordedAt: { en: "Consent recorded on ${date}", hi: "सहमति ${date} को दर्ज हुई" },
  consentRemove: { en: "Remove consent record", hi: "सहमति का रिकॉर्ड हटाएँ" },
  deleteLearner: { en: "Delete this learner and all their data", hi: "इस सीखने वाले और उसका सारा डेटा मिटाएँ" },
  deleteSure: { en: "Delete ${name} and everything saved about them? This cannot be undone.", hi: "${name} और उनके बारे में सब कुछ मिटाएँ? यह वापस नहीं आएगा।" },
  deleteConfirm: { en: "Yes, delete everything", hi: "हाँ, सब मिटाएँ" },
  backToList: { en: "Back to the list", hi: "सूची पर वापस" },

  settingsCentre: { en: "Centre", hi: "केंद्र" },
  onlineUpdates: { en: "Online updates", hi: "ऑनलाइन अपडेट" },
  onlineUpdatesExplain: {
    en: "Saarthi never uses the internet unless you turn this on. When it is on, this computer may look for new lessons and app versions online. Nothing about learners is ever sent. Most centres keep it off and use a USB drive.",
    hi: "आप जब तक इसे चालू नहीं करते, सारथी इंटरनेट इस्तेमाल नहीं करती। चालू होने पर यह कंप्यूटर नए पाठ और ऐप के नए संस्करण ऑनलाइन खोज सकता है। सीखने वालों के बारे में कुछ भी कभी नहीं भेजा जाता। ज़्यादातर केंद्र इसे बंद रखते हैं और यूएसबी इस्तेमाल करते हैं।",
  },
  changePassword: { en: "Change password", hi: "पासवर्ड बदलें" },
  currentPassword: { en: "Current password", hi: "मौजूदा पासवर्ड" },
  passwordChanged: { en: "Password changed", hi: "पासवर्ड बदल गया" },
  saveSettings: { en: "Save", hi: "सेव करें" },

  exportTitle: { en: "Export progress to a USB drive", hi: "प्रगति यूएसबी ड्राइव में एक्सपोर्ट करें" },
  exportExplain: { en: "The file has a code for each learner, never a name, and no answers or questions.", hi: "फ़ाइल में हर सीखने वाले का कोड होता है, नाम कभी नहीं, और कोई जवाब या सवाल नहीं।" },
  exportButton: { en: "Export to USB", hi: "यूएसबी में एक्सपोर्ट करें" },
  exportButtonBrowser: { en: "Download the file", hi: "फ़ाइल डाउनलोड करें" },
  exportWithNames: { en: "Also save a separate file with names (only learners whose guardian consent is recorded)", hi: "नामों की अलग फ़ाइल भी सेव करें (सिर्फ़ उनके जिनकी अभिभावक सहमति दर्ज है)" },
  exportNamesNote: { en: "The names go in their own file and are never inside the progress file. Keep it safe and share it only as agreed.", hi: "नाम अलग फ़ाइल में जाते हैं, प्रगति वाली फ़ाइल में कभी नहीं। इसे सुरक्षित रखिए और सिर्फ़ तय की गई शर्तों पर साझा कीजिए।" },
  exportDoneUsb: { en: "Saved to the USB drive (folder saarthi-exports): ${files}", hi: "यूएसबी ड्राइव में सेव हो गया (फ़ोल्डर saarthi-exports): ${files}" },
  exportDoneDownload: { en: "The file was downloaded: ${files}", hi: "फ़ाइल डाउनलोड हो गई: ${files}" },
  exportNoUsb: { en: "No USB drive was found. Plug one in and try again.", hi: "कोई यूएसबी ड्राइव नहीं मिली। एक लगाइए और फिर कोशिश कीजिए।" },
  exportError: { en: "The export did not work. Please try again.", hi: "एक्सपोर्ट नहीं हो पाया। कृपया फिर कोशिश कीजिए।" },

  updatesTitle: { en: "Updates", hi: "अपडेट" },
  updatesInstalled: { en: "Installed: app ${app}, lessons ${content}", hi: "इंस्टॉल: ऐप ${app}, पाठ ${content}" },
  updatesInstalledVoice: { en: "Voice pack ${voice}", hi: "आवाज़ पैक ${voice}" },
  updatesVoiceNone: { en: "not installed", hi: "इंस्टॉल नहीं है" },
  updatesBundled: { en: "built in", hi: "ऐप के साथ" },
  updatesScan: { en: "Look for updates on USB", hi: "यूएसबी पर अपडेट खोजें" },
  updatesScanning: { en: "Looking…", hi: "खोज रहे हैं…" },
  updatesUnavailable: { en: "Updates can be installed only in the Windows app, not in the web version.", hi: "अपडेट सिर्फ़ विंडोज़ ऐप में इंस्टॉल हो सकते हैं, वेब संस्करण में नहीं।" },
  updatesOnlineOff: { en: "Online updates are off. Turn them on in Settings if you want them.", hi: "ऑनलाइन अपडेट बंद हैं। चाहें तो सेटिंग में चालू कीजिए।" },
  updatesOnlineMissing: { en: "Online updates are not available in this version yet. Please use a USB drive.", hi: "इस संस्करण में ऑनलाइन अपडेट अभी उपलब्ध नहीं हैं। कृपया यूएसबी इस्तेमाल कीजिए।" },
  updatesNothing: { en: "No update packs found. Plug in the USB drive that has the saarthi-packs folder.", hi: "कोई अपडेट पैक नहीं मिला। saarthi-packs फ़ोल्डर वाली यूएसबी ड्राइव लगाइए।" },
  updateKindContent: { en: "Lessons", hi: "पाठ" },
  updateKindVoice: { en: "Voice", hi: "आवाज़" },
  updateKindApp: { en: "App", hi: "ऐप" },
  updateStatusNewer: { en: "Newer version ${version}. Ready to install.", hi: "नया संस्करण ${version}। इंस्टॉल के लिए तैयार।" },
  updateStatusCurrent: { en: "Version ${version}: you already have this.", hi: "संस्करण ${version}: यह आपके पास पहले से है।" },
  updateStatusOlder: { en: "Version ${version} is older than what is installed.", hi: "संस्करण ${version} इंस्टॉल किए हुए से पुराना है।" },
  updateStatusBadSignature: { en: "Not safe: the signature does not match. Do not use this pack.", hi: "सुरक्षित नहीं: हस्ताक्षर मेल नहीं खाता। यह पैक इस्तेमाल न करें।" },
  updateStatusUnknownKey: { en: "Not trusted: it was signed by a key this app does not know.", hi: "भरोसेमंद नहीं: इस पर ऐसी कुंजी का हस्ताक्षर है जिसे यह ऐप नहीं जानता।" },
  updateStatusInvalid: { en: "This pack is damaged or incomplete.", hi: "यह पैक ख़राब या अधूरा है।" },
  updateStatusNeedsApp: { en: "Version ${version} needs app version ${minimum} or newer. Install the app update first.", hi: "संस्करण ${version} के लिए ऐप संस्करण ${minimum} या नया चाहिए। पहले ऐप अपडेट इंस्टॉल कीजिए।" },
  updateStatusNotForThisApp: { en: "This pack is not for this app or this kind of computer.", hi: "यह पैक इस ऐप या इस तरह के कंप्यूटर के लिए नहीं है।" },
  updateInstall: { en: "Install", hi: "इंस्टॉल करें" },
  updateInstalling: { en: "Installing… please do not unplug the drive.", hi: "इंस्टॉल हो रहा है… कृपया ड्राइव न निकालिए।" },
  updateInstalledContent: { en: "Lessons ${version} installed and ready to use.", hi: "पाठ ${version} इंस्टॉल हो गए और इस्तेमाल के लिए तैयार हैं।" },
  updateInstalledApp: { en: "App ${version} is ready. It will be installed the next time Saarthi is restarted.", hi: "ऐप ${version} तैयार है। सारथी को अगली बार दोबारा चालू करने पर यह इंस्टॉल होगा।" },
  updateFailed: { en: "The update did not install: ${reason}", hi: "अपडेट इंस्टॉल नहीं हुआ: ${reason}" },
  rollbackContent: { en: "Go back to the previous lessons (${version})", hi: "पिछले पाठों (${version}) पर वापस जाएँ" },
  rollbackSure: { en: "Go back to lessons ${version}?", hi: "पाठ ${version} पर वापस जाएँ?" },
  rollbackDone: { en: "Back to lessons ${version}.", hi: "पाठ ${version} पर वापस आ गए।" },
  rollbackNone: { en: "There are no earlier lessons to go back to.", hi: "वापस जाने के लिए कोई पुराने पाठ नहीं हैं।" },
} as const satisfies Record<string, LocalizedText>;

export type FacilitatorKey = keyof typeof FACILITATOR_STRINGS;

export function facilitatorText(key: FacilitatorKey, vars: Record<string, string> = {}): LocalizedText {
  const text: LocalizedText = FACILITATOR_STRINGS[key];
  return fillLocalized(text, vars);
}

export type FacilitatorTFn = (key: FacilitatorKey, vars?: Record<string, string>) => string;

/** Component helper: a facilitator string in the current language. */
export function useFT(): FacilitatorTFn {
  const { lang } = useApp();
  return useCallback((key, vars = {}) => localize(facilitatorText(key, vars), lang), [lang]);
}
