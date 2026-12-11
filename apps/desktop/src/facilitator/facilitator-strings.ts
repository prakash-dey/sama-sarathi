import type { LocalizedText } from "@saarthi/core";
import { fillLocalized, localize } from "@saarthi/core";
import { useCallback } from "react";
import { useApp } from "../app-context";
import type { CompleteLocalizedText } from "../ui-strings";

/**
 * UI chrome for the facilitator side (set-up, learner table, updates, export, settings).
 * Kept apart from `ui-strings.ts` because facilitators and learners are different audiences;
 * same rules: every entry has English, Hindi and Hinglish (checked by facilitator-strings.test.ts).
 */
export const FACILITATOR_STRINGS = {
  teacher: { en: "Teacher", hi: "शिक्षक", hinglish: "Teacher" },
  facilitatorTitle: { en: "Facilitator", hi: "सहायक (फैसिलिटेटर)", hinglish: "Facilitator" },
  leave: { en: "Leave", hi: "बाहर निकलें", hinglish: "Bahar niklein" },
  password: { en: "Password", hi: "पासवर्ड", hinglish: "Password" },
  enter: { en: "Enter", hi: "अंदर जाएँ", hinglish: "Andar jaayein" },
  wrongPassword: { en: "That password is not right.", hi: "यह पासवर्ड सही नहीं है।", hinglish: "Yeh password sahi nahi hai." },
  passwordUnavailable: { en: "A password cannot be checked here (a secure window is needed).", hi: "यहाँ पासवर्ड जाँचा नहीं जा सकता (सुरक्षित विंडो चाहिए)।", hinglish: "Yahan password jaancha nahi ja sakta (surakshit window chahiye)." },
  notSetUp: { en: "This centre is not set up yet. Let us set it up now.", hi: "यह केंद्र अभी सेट नहीं हुआ है। चलिए अभी सेट करें।", hinglish: "Yeh centre abhi set nahi hua hai. Chaliye abhi set karein." },
  saved: { en: "Saved", hi: "सेव हो गया", hinglish: "Save ho gaya" },
  back: { en: "Back", hi: "पीछे", hinglish: "Peeche" },
  next: { en: "Next", hi: "आगे", hinglish: "Aage" },
  finish: { en: "Finish", hi: "पूरा करें", hinglish: "Poora karein" },
  yes: { en: "Yes", hi: "हाँ", hinglish: "Haan" },
  no: { en: "No", hi: "नहीं", hinglish: "Nahi" },
  cancel: { en: "Cancel", hi: "रद्द करें", hinglish: "Cancel karein" },

  setupTitle: { en: "Set up this centre", hi: "इस केंद्र को सेट करें", hinglish: "Is centre ko set karein" },
  setupIntro: { en: "This takes about two minutes. You only do it once.", hi: "इसमें लगभग दो मिनट लगते हैं। यह सिर्फ़ एक बार करना है।", hinglish: "Ismein lagbhag do minute lagte hain. Yeh sirf ek baar karna hai." },
  setupSay: { en: "Welcome. Let us set up this centre. First, choose a password that only you will know.", hi: "स्वागत है। चलिए इस केंद्र को सेट करें। पहले एक पासवर्ड चुनिए जो सिर्फ़ आपको पता हो।", hinglish: "Swagat hai. Chaliye is centre ko set karein. Pehle ek password chuniye jo sirf aapko pata ho." },
  centreName: { en: "Centre name", hi: "केंद्र का नाम", hinglish: "Centre ka naam" },
  defaultLanguage: { en: "Default language", hi: "शुरुआती भाषा", hinglish: "Shuruaati bhaasha" },
  newPassword: { en: "Choose a password", hi: "पासवर्ड चुनिए", hinglish: "Password chuniye" },
  repeatPassword: { en: "Type the password again", hi: "पासवर्ड फिर से लिखिए", hinglish: "Password phir se likhiye" },
  passwordTooShort: { en: "The password needs at least ${count} characters.", hi: "पासवर्ड में कम से कम ${count} अक्षर होने चाहिए।", hinglish: "Password mein kam se kam ${count} akshar hone chahiye." },
  passwordsDiffer: { en: "The two passwords are not the same.", hi: "दोनों पासवर्ड एक जैसे नहीं हैं।", hinglish: "Dono password ek jaise nahi hain." },
  centreNameMissing: { en: "Please type the centre's name.", hi: "कृपया केंद्र का नाम लिखिए।", hinglish: "Kripya centre ka naam likhiye." },
  passwordWarning: { en: "Keep this password safe. If you forget it, the facilitator view cannot be opened.", hi: "यह पासवर्ड संभालकर रखिए। भूल गए तो फैसिलिटेटर व्यू नहीं खुलेगा।", hinglish: "Yeh password sambhalkar rakhiye. Bhool gaye toh facilitator view nahi khulega." },

  audioTitle: { en: "Check the speaker and microphone", hi: "स्पीकर और माइक्रोफ़ोन जाँचिए", hinglish: "Speaker aur microphone jaanchiye" },
  audioSpeakerStep: { en: "1. Speaker", hi: "1. स्पीकर", hinglish: "1. Speaker" },
  audioPlay: { en: "Play a test phrase", hi: "जाँच का वाक्य सुनाएँ", hinglish: "Jaanch ka vaakya sunaein" },
  audioHeard: { en: "Did you hear it?", hi: "क्या आपने सुना?", hinglish: "Kya aapne suna?" },
  audioHeardYes: { en: "Yes, I heard it", hi: "हाँ, सुनाई दिया", hinglish: "Haan, sunaayi diya" },
  audioHeardNo: { en: "No, I did not hear it", hi: "नहीं, सुनाई नहीं दिया", hinglish: "Nahi, sunaayi nahi diya" },
  audioNoSound: { en: "Check that the volume is up and the speaker or headphones are plugged in, then play it again. You can finish set-up and fix this later.", hi: "देखिए आवाज़ बढ़ी हुई है और स्पीकर या हेडफ़ोन लगे हैं, फिर दोबारा सुनाइए। आप सेट-अप पूरा करके यह बाद में भी ठीक कर सकते हैं।", hinglish: "Dekhiye awaaz badhi hui hai aur speaker ya headphones lage hain, phir dobaara sunaiye. Aap set-up poora karke yeh baad mein bhi theek kar sakte hain." },
  audioMicStep: { en: "2. Microphone", hi: "2. माइक्रोफ़ोन", hinglish: "2. Microphone" },
  audioMicHint: { en: "Press Record, say \"${phrase}\", then press Stop.", hi: "रिकॉर्ड दबाइए, \"${phrase}\" बोलिए, फिर रोकें दबाइए।", hinglish: "Record dabaiye, \"${phrase}\" boliye, phir rokein dabaiye." },
  audioRecord: { en: "Record", hi: "रिकॉर्ड करें", hinglish: "Record karein" },
  audioStop: { en: "Stop", hi: "रोकें", hinglish: "Rokein" },
  audioHeardYou: { en: "I heard: ${text}", hi: "मैंने सुना: ${text}", hinglish: "Maine suna: ${text}" },
  audioHeardNothing: { en: "I did not understand anything. Try again, closer to the microphone.", hi: "मुझे कुछ समझ नहीं आया। माइक्रोफ़ोन के पास से फिर कोशिश कीजिए।", hinglish: "Mujhe kuch samajh nahi aaya. Microphone ke paas se phir koshish kijiye." },
  audioMicSkipped: { en: "The microphone check is not available in this version. It will be added with voice input.", hi: "इस संस्करण में माइक्रोफ़ोन जाँच उपलब्ध नहीं है। आवाज़ से बोलने की सुविधा के साथ यह जुड़ेगी।", hinglish: "Is version mein microphone jaanch uplabdh nahi hai. Awaaz se bolne ki suvidha ke saath yeh judegi." },
  audioMicError: { en: "The microphone could not be used.", hi: "माइक्रोफ़ोन इस्तेमाल नहीं हो पाया।", hinglish: "Microphone istemaal nahi ho paaya." },
  setupDone: { en: "All set. This centre is ready.", hi: "सब तैयार है। यह केंद्र तैयार है।", hinglish: "Sab taiyaar hai. Yeh centre taiyaar hai." },
  setupSaveError: { en: "Could not save the settings. Please try again.", hi: "सेटिंग सेव नहीं हो पाई। कृपया फिर कोशिश कीजिए।", hinglish: "Setting save nahi ho paayi. Kripya phir koshish kijiye." },

  tabLearners: { en: "Learners", hi: "सीखने वाले", hinglish: "Seekhne wale" },
  tabUpdates: { en: "Updates", hi: "अपडेट", hinglish: "Update" },
  tabExport: { en: "Export", hi: "एक्सपोर्ट", hinglish: "Export" },
  tabSettings: { en: "Settings", hi: "सेटिंग", hinglish: "Setting" },
  colLearner: { en: "Learner", hi: "सीखने वाला", hinglish: "Seekhne wala" },
  colCode: { en: "Code", hi: "कोड", hinglish: "Code" },
  colStories: { en: "Stories passed", hi: "पास की कहानियाँ", hinglish: "Paas ki kahaaniyaan" },
  colQuiz: { en: "Quiz before / after", hi: "क्विज़ पहले / बाद", hinglish: "Quiz pehle / baad" },
  colTasks: { en: "Tasks learned", hi: "सीखे काम", hinglish: "Seekhe kaam" },
  colLastActive: { en: "Last active", hi: "आख़िरी बार", hinglish: "Aakhiri baar" },
  colConsent: { en: "Consent", hi: "सहमति", hinglish: "Sahmati" },
  neverActive: { en: "Not yet", hi: "अभी नहीं", hinglish: "Abhi nahi" },
  noLearners: { en: "No learners yet.", hi: "अभी कोई सीखने वाला नहीं है।", hinglish: "Abhi koi seekhne wala nahi hai." },
  quizNone: { en: "–", hi: "–", hinglish: "–" },
  quizScore: { en: "${score}/${total}", hi: "${score}/${total}", hinglish: "${score}/${total}" },
  consentYes: { en: "Recorded", hi: "दर्ज है", hinglish: "Darj hai" },
  consentNo: { en: "Not recorded", hi: "दर्ज नहीं", hinglish: "Darj nahi" },
  openLearner: { en: "Open", hi: "खोलें", hinglish: "Kholein" },
  stuckTitle: { en: "Where learners need help", hi: "जहाँ सीखने वालों को मदद चाहिए", hinglish: "Jahan seekhne walon ko madad chahiye" },
  stuckNone: { en: "No one has needed help yet.", hi: "अभी तक किसी को मदद नहीं चाहिए पड़ी।", hinglish: "Abhi tak kisi ko madad nahi chahiye padi." },
  stuckRow: { en: "${task}, step ${step}: ${count} times", hi: "${task}, चरण ${step}: ${count} बार", hinglish: "${task}, step ${step}: ${count} baar" },

  detailProgress: { en: "Progress", hi: "प्रगति", hinglish: "Progress" },
  detailSkills: { en: "Skills", hi: "हुनर", hinglish: "Hunar" },
  skillRow: { en: "${task}: done ${count} times", hi: "${task}: ${count} बार किया", hinglish: "${task}: ${count} baar kiya" },
  skillLearned: { en: "learned", hi: "सीख लिया", hinglish: "Seekh liya" },
  detailNotShared: { en: "This learner has not agreed to share detailed activity. Only progress and skills are shown.", hi: "इस सीखने वाले ने विस्तृत गतिविधि साझा करने की अनुमति नहीं दी है। सिर्फ़ प्रगति और हुनर दिख रहे हैं।", hinglish: "Is seekhne wale ne detailed activity share karne ki permission nahi di hai. Sirf progress aur hunar dikh rahe hain." },
  detailQuestions: { en: "Questions asked", hi: "पूछे गए सवाल", hinglish: "Poochhe gaye sawaal" },
  detailNoQuestions: { en: "No questions yet.", hi: "अभी कोई सवाल नहीं।", hinglish: "Abhi koi sawaal nahi." },
  detailStruggles: { en: "Needed help with", hi: "इनमें मदद चाहिए थी", hinglish: "Inmein madad chahiye thi" },
  detailStuck: { en: "Steps that needed help", hi: "जिन चरणों में मदद चाहिए थी", hinglish: "Jin steps mein madad chahiye thi" },
  recordConsent: { en: "The guardian has given consent", hi: "अभिभावक ने सहमति दी है", hinglish: "Guardian ne sahmati di hai" },
  consentRecordedAt: { en: "Consent recorded on ${date}", hi: "सहमति ${date} को दर्ज हुई", hinglish: "Sahmati ${date} ko darj hui" },
  consentRemove: { en: "Remove consent record", hi: "सहमति का रिकॉर्ड हटाएँ", hinglish: "Sahmati ka record hataein" },
  deleteLearner: { en: "Delete this learner and all their data", hi: "इस सीखने वाले और उसका सारा डेटा मिटाएँ", hinglish: "Is seekhne wale aur uska saara data delete karein" },
  deleteSure: { en: "Delete ${name} and everything saved about them? This cannot be undone.", hi: "${name} और उनके बारे में सब कुछ मिटाएँ? यह वापस नहीं आएगा।", hinglish: "${name} aur unke baare mein sab kuch delete karein? Yeh wapas nahi aayega." },
  deleteConfirm: { en: "Yes, delete everything", hi: "हाँ, सब मिटाएँ", hinglish: "Haan, sab delete karein" },
  backToList: { en: "Back to the list", hi: "सूची पर वापस", hinglish: "List par wapas" },

  settingsCentre: { en: "Centre", hi: "केंद्र", hinglish: "Centre" },
  onlineUpdates: { en: "Online updates", hi: "ऑनलाइन अपडेट", hinglish: "Online update" },
  onlineUpdatesExplain: {
    en: "Saarthi never uses the internet unless you turn this on. When it is on, this computer may look for new lessons and app versions online. Nothing about learners is ever sent. Most centres keep it off and use a USB drive.",
    hi: "आप जब तक इसे चालू नहीं करते, सारथी इंटरनेट इस्तेमाल नहीं करती। चालू होने पर यह कंप्यूटर नए पाठ और ऐप के नए संस्करण ऑनलाइन खोज सकता है। सीखने वालों के बारे में कुछ भी कभी नहीं भेजा जाता। ज़्यादातर केंद्र इसे बंद रखते हैं और यूएसबी इस्तेमाल करते हैं।",
    hinglish: "Aap jab tak ise chaalu nahi karte, Saarthi internet istemaal nahi karti. Chaalu hone par yeh computer naye lesson aur app ke naye version online khoj sakta hai. Seekhne walon ke baare mein kuch bhi kabhi nahi bheja jaata. Zyaadatar centre ise band rakhte hain aur USB istemaal karte hain.",
  },
  changePassword: { en: "Change password", hi: "पासवर्ड बदलें", hinglish: "Password badlein" },
  currentPassword: { en: "Current password", hi: "मौजूदा पासवर्ड", hinglish: "Maujooda password" },
  passwordChanged: { en: "Password changed", hi: "पासवर्ड बदल गया", hinglish: "Password badal gaya" },
  saveSettings: { en: "Save", hi: "सेव करें", hinglish: "Save karein" },

  exportTitle: { en: "Export progress to a USB drive", hi: "प्रगति यूएसबी ड्राइव में एक्सपोर्ट करें", hinglish: "Progress USB drive mein export karein" },
  exportExplain: { en: "The file has a code for each learner, never a name, and no answers or questions.", hi: "फ़ाइल में हर सीखने वाले का कोड होता है, नाम कभी नहीं, और कोई जवाब या सवाल नहीं।", hinglish: "File mein har seekhne wale ka code hota hai, naam kabhi nahi, aur koi jawab ya sawaal nahi." },
  exportButton: { en: "Export to USB", hi: "यूएसबी में एक्सपोर्ट करें", hinglish: "USB mein export karein" },
  exportButtonBrowser: { en: "Download the file", hi: "फ़ाइल डाउनलोड करें", hinglish: "File download karein" },
  exportWithNames: { en: "Also save a separate file with names (only learners whose guardian consent is recorded)", hi: "नामों की अलग फ़ाइल भी सेव करें (सिर्फ़ उनके जिनकी अभिभावक सहमति दर्ज है)", hinglish: "Naamon ki alag file bhi save karein (sirf unke jinki guardian sahmati darj hai)" },
  exportNamesNote: { en: "The names go in their own file and are never inside the progress file. Keep it safe and share it only as agreed.", hi: "नाम अलग फ़ाइल में जाते हैं, प्रगति वाली फ़ाइल में कभी नहीं। इसे सुरक्षित रखिए और सिर्फ़ तय की गई शर्तों पर साझा कीजिए।", hinglish: "Naam alag file mein jaate hain, progress wali file mein kabhi nahi. Ise surakshit rakhiye aur sirf tay ki gayi sharton par share kijiye." },
  exportDoneUsb: { en: "Saved to the USB drive (folder saarthi-exports): ${files}", hi: "यूएसबी ड्राइव में सेव हो गया (फ़ोल्डर saarthi-exports): ${files}", hinglish: "USB drive mein save ho gaya (folder saarthi-exports): ${files}" },
  exportDoneDownload: { en: "The file was downloaded: ${files}", hi: "फ़ाइल डाउनलोड हो गई: ${files}", hinglish: "File download ho gayi: ${files}" },
  exportNoUsb: { en: "No USB drive was found. Plug one in and try again.", hi: "कोई यूएसबी ड्राइव नहीं मिली। एक लगाइए और फिर कोशिश कीजिए।", hinglish: "Koi USB drive nahi mili. Ek lagaiye aur phir koshish kijiye." },
  exportError: { en: "The export did not work. Please try again.", hi: "एक्सपोर्ट नहीं हो पाया। कृपया फिर कोशिश कीजिए।", hinglish: "Export nahi ho paaya. Kripya phir koshish kijiye." },

  updatesTitle: { en: "Updates", hi: "अपडेट", hinglish: "Update" },
  updatesInstalled: { en: "Installed: app ${app}, lessons ${content}", hi: "इंस्टॉल: ऐप ${app}, पाठ ${content}", hinglish: "Install: app ${app}, lesson ${content}" },
  updatesInstalledVoice: { en: "Voice pack ${voice}", hi: "आवाज़ पैक ${voice}", hinglish: "Awaaz pack ${voice}" },
  updatesVoiceNone: { en: "not installed", hi: "इंस्टॉल नहीं है", hinglish: "Install nahi hai" },
  updatesBundled: { en: "built in", hi: "ऐप के साथ", hinglish: "App ke saath" },
  updatesScan: { en: "Look for updates on USB", hi: "यूएसबी पर अपडेट खोजें", hinglish: "USB par update khojein" },
  updatesScanning: { en: "Looking…", hi: "खोज रहे हैं…", hinglish: "Khoj rahe hain…" },
  updatesUnavailable: { en: "Updates can be installed only in the Windows app, not in the web version.", hi: "अपडेट सिर्फ़ विंडोज़ ऐप में इंस्टॉल हो सकते हैं, वेब संस्करण में नहीं।", hinglish: "Update sirf Windows app mein install ho sakte hain, web version mein nahi." },
  updatesOnlineOff: { en: "Online updates are off. Turn them on in Settings if you want them.", hi: "ऑनलाइन अपडेट बंद हैं। चाहें तो सेटिंग में चालू कीजिए।", hinglish: "Online update band hain. Chahein toh setting mein chaalu kijiye." },
  updatesOnlineMissing: { en: "Online updates are not available in this version yet. Please use a USB drive.", hi: "इस संस्करण में ऑनलाइन अपडेट अभी उपलब्ध नहीं हैं। कृपया यूएसबी इस्तेमाल कीजिए।", hinglish: "Is version mein online update abhi uplabdh nahi hain. Kripya USB istemaal kijiye." },
  updatesNothing: { en: "No update packs found. Plug in the USB drive that has the saarthi-packs folder.", hi: "कोई अपडेट पैक नहीं मिला। saarthi-packs फ़ोल्डर वाली यूएसबी ड्राइव लगाइए।", hinglish: "Koi update pack nahi mila. saarthi-packs folder wali USB drive lagaiye." },
  updateKindContent: { en: "Lessons", hi: "पाठ", hinglish: "Lesson" },
  updateKindVoice: { en: "Voice", hi: "आवाज़", hinglish: "Awaaz" },
  updateKindApp: { en: "App", hi: "ऐप", hinglish: "App" },
  updateStatusNewer: { en: "Newer version ${version}. Ready to install.", hi: "नया संस्करण ${version}। इंस्टॉल के लिए तैयार।", hinglish: "Naya version ${version}. Install ke liye taiyaar." },
  updateStatusCurrent: { en: "Version ${version}: you already have this.", hi: "संस्करण ${version}: यह आपके पास पहले से है।", hinglish: "Version ${version}: yeh aapke paas pehle se hai." },
  updateStatusOlder: { en: "Version ${version} is older than what is installed.", hi: "संस्करण ${version} इंस्टॉल किए हुए से पुराना है।", hinglish: "Version ${version} install kiye hue se purana hai." },
  updateStatusBadSignature: { en: "Not safe: the signature does not match. Do not use this pack.", hi: "सुरक्षित नहीं: हस्ताक्षर मेल नहीं खाता। यह पैक इस्तेमाल न करें।", hinglish: "Surakshit nahi: signature match nahi karta. Yeh pack istemaal na karein." },
  updateStatusUnknownKey: { en: "Not trusted: it was signed by a key this app does not know.", hi: "भरोसेमंद नहीं: इस पर ऐसी कुंजी का हस्ताक्षर है जिसे यह ऐप नहीं जानता।", hinglish: "Bharosemand nahi: is par aisi key ka signature hai jise yeh app nahi jaanta." },
  updateStatusInvalid: { en: "This pack is damaged or incomplete.", hi: "यह पैक ख़राब या अधूरा है।", hinglish: "Yeh pack kharaab ya adhoora hai." },
  updateStatusNeedsApp: { en: "Version ${version} needs app version ${minimum} or newer. Install the app update first.", hi: "संस्करण ${version} के लिए ऐप संस्करण ${minimum} या नया चाहिए। पहले ऐप अपडेट इंस्टॉल कीजिए।", hinglish: "Version ${version} ke liye app version ${minimum} ya naya chahiye. Pehle app update install kijiye." },
  updateStatusNotForThisApp: { en: "This pack is not for this app or this kind of computer.", hi: "यह पैक इस ऐप या इस तरह के कंप्यूटर के लिए नहीं है।", hinglish: "Yeh pack is app ya is tarah ke computer ke liye nahi hai." },
  updateInstall: { en: "Install", hi: "इंस्टॉल करें", hinglish: "Install karein" },
  updateInstalling: { en: "Installing… please do not unplug the drive.", hi: "इंस्टॉल हो रहा है… कृपया ड्राइव न निकालिए।", hinglish: "Install ho raha hai… kripya drive na nikaaliye." },
  updateInstalledContent: { en: "Lessons ${version} installed and ready to use.", hi: "पाठ ${version} इंस्टॉल हो गए और इस्तेमाल के लिए तैयार हैं।", hinglish: "Lesson ${version} install ho gaye aur istemaal ke liye taiyaar hain." },
  updateInstalledApp: { en: "App ${version} is ready. It will be installed the next time Saarthi is restarted.", hi: "ऐप ${version} तैयार है। सारथी को अगली बार दोबारा चालू करने पर यह इंस्टॉल होगा।", hinglish: "App ${version} taiyaar hai. Saarthi ko agli baar dobaara chaalu karne par yeh install hoga." },
  updateFailed: { en: "The update did not install: ${reason}", hi: "अपडेट इंस्टॉल नहीं हुआ: ${reason}", hinglish: "Update install nahi hua: ${reason}" },
  rollbackContent: { en: "Go back to the previous lessons (${version})", hi: "पिछले पाठों (${version}) पर वापस जाएँ", hinglish: "Pichhle lessons (${version}) par wapas jaayein" },
  rollbackSure: { en: "Go back to lessons ${version}?", hi: "पाठ ${version} पर वापस जाएँ?", hinglish: "Lesson ${version} par wapas jaayein?" },
  rollbackDone: { en: "Back to lessons ${version}.", hi: "पाठ ${version} पर वापस आ गए।", hinglish: "Lesson ${version} par wapas aa gaye." },
  rollbackNone: { en: "There are no earlier lessons to go back to.", hi: "वापस जाने के लिए कोई पुराने पाठ नहीं हैं।", hinglish: "Wapas jaane ke liye koi purane lesson nahi hain." },
} as const satisfies Record<string, LocalizedText>;

export type FacilitatorKey = keyof typeof FACILITATOR_STRINGS;

/** Compile-time check that every facilitator string has en, hi and hinglish. */
const COMPLETE_STRINGS: Record<FacilitatorKey, CompleteLocalizedText> = FACILITATOR_STRINGS;

export function facilitatorText(key: FacilitatorKey, vars: Record<string, string> = {}): LocalizedText {
  const text: LocalizedText = COMPLETE_STRINGS[key];
  return fillLocalized(text, vars);
}

export type FacilitatorTFn = (key: FacilitatorKey, vars?: Record<string, string>) => string;

/** Component helper: a facilitator string in the current language. */
export function useFT(): FacilitatorTFn {
  const { lang } = useApp();
  return useCallback((key, vars = {}) => localize(facilitatorText(key, vars), lang), [lang]);
}
