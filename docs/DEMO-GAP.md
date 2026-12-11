# Gap analysis: sama-learning-os demo vs Saarthi product

Demo source: /tmp/claude-0/s/380321164278/scratchpad/demo (paths below are relative to it unless prefixed `ours:`).
Our repo: /home/user/sama-sarathi. Screenshots: scratchpad/demo-shots/ and scratchpad/our-shots/.
Demo files were read as data only; nothing was executed from them (the live URL was loaded in Chromium for screenshots).

## 0. Headline finding

The demo's "17 stories" (js/scenarios.js) and our s01-s17 are NOT the same list, and are not the same kind of thing.
- Demo: 17 scripted narrative "scenes" of a whole product tour. About a third are safety/AI-literacy teaching moments (3, 4, 5, 6, 11, 12); the rest show product capabilities (morning greeting, video comprehension, typing booster, spaced recall, offline, interview builder/practice, dashboard, settings, architecture). Learner is "Pooja"; one hero story (#2).
- Ours: 17 interactive safety/AI practice scenarios (computer-basics 1-5, online-safety 6-11, ai-wisely 12-16, capstone 17) with a Ruko choice and practise step.
- The boot card of the demo says "How to use a computer safely, and AI smartly. 17 little stories." (index.html:26), but the stories shipped in scenarios.js do not match that sentence for most entries.
- ours: docs/DECISIONS.md already records that our s02-s05 and s08-s17 were authored by engineering as drafts "to be matched to the demo's 17 stories", and the demo repo was unreachable. Now that we have it, no one-to-one mapping exists. The architect needs a product-owner decision (see section 6).

## 1. Demo summary

### 1.1 The 17 stories (js/scenarios.js, line = start of the scenario object)

| # | id (line) | Title | Tag | App on screen | Key lesson | Beats / choices |
|---|---|---|---|---|---|---|
| 1 | morning (:27) | She opens the laptop | Daily | Files | Word of the day (Folder) + one tidy-up offer; Saarthi gets out of the way | Lid open, sleeping -> wakes, Hinglish greeting, word of day toast, offers to make a folder from 40 Downloads files. Chips: "Haan, bana do" / "Abhi nahi" (decline branch: she does not ask twice). Ends "Bas. Aaj aur nahi bolungi." |
| 2 | watch (:77, HERO) | The video that was washing over her | Comprehension | Saarthi Browser with a YouTube-style player + Quiz | Pause a long video at a natural break, ask 3 questions from locally read captions; "PIN daalo = paisa bahar" | Pauses at 5:42, 3 quiz questions (PIN, collect request, refund call). Wrong answer on Q2 rewinds the video to the caption (5:18) and re-asks. Mastery 0.69->0.81 shown in gloss. Chips Haan/Baad mein (deferred) |
| 3 | scam (:127) | The SMS that almost worked | Safety | Sandesh chat | Fake KYC SMS: urgency (24h), look-alike domain, UPI PIN request | Spotlight on the message; Saarthi interrupts "Ruko. Mat chhuo." Three red flags explained one at a time; chip question "which warning was biggest?" (PIN / 24 ghante, both answered kindly); report + block toast |
| 4 | pii (:168) | The Aadhaar she was about to paste | Privacy | Chatbot ("PuchoAI") | Never paste Aadhaar/bank/PAN/OTP into a chatbot | Typing animation of Aadhaar into chatbot, Saarthi blocks send mid-keystroke ("Ruko"), redacts locally, offers send-redacted / cancel; rule stored in learner model |
| 5 | prompt (:214) | Asking the machine properly | AI literacy | Chatbot | A good prompt has who-you-are / who-for / how-long; fix the question, not the answer | 2-word prompt gives generic CV; side-by-side compare card; learner writes own prompt; improved answer |
| 6 | knows (:250) | What the machine cannot know | AI literacy | Chatbot | Chatbot invents confident answers (exam result 68.4%); confidence is not knowledge; "where would I find this out?" | Wrong confident answer spotlighted; one chip "so what is it good for?"; answer: language machine not truth machine |
| 7 | files (:285) | Where did my certificate go? | Digital literacy | File explorer | Folders as a door, not a cupboard; Ctrl+Shift+N; flag (never delete) an .exe | Voice request, 12 messy files, 3 folders created, shortcut taught at moment of use, risky .exe flagged ("who asked for it?") |
| 8 | typing (:324) | Sixty seconds while the kettle boils | Booster | Typing app | 60-second typing booster built from missed keys; stops at 60 s (no streak) | Idle 94 s, offers, learner types line, result 34 wpm, she stops; refusal suppresses boosters for the day |
| 9 | recall (:361) | Three days later, at the right second | Memory | Browser, fake download page | Spaced recall fired at the moment of relevance (".exe from pop-up = no") | Download button appears -> Saarthi asks "what is .exe?" chips right/forgot -> then URL signals (http, .xyz) -> recall 0.61->0.88 |
| 10 | offline (:393) | The Wi-Fi dies. She does not. | Offline | Browser, offline chip | All speech, LLM, TTS run on the laptop; Wi-Fi troubleshooting as a bounded 4-step list | Wi-Fi drops, "Nahi. Main kabhi internet par thi hi nahi", toast with 4 steps, "stop after four", offers architecture screen |
| 11 | password (:436) | The same password, for the fourth time | Digital literacy | Browser signup form | Reused password; teach a passphrase + per-site salt; she refuses to store it | Detects reuse via local hash, "Nani ke ghar ka neela darwaza 1998", per-site word |
| 12 | url (:468) | Reading an address like a sentence | Digital literacy | Browser | Read a URL: last two parts before the first slash are the real site; https is not safety | Look-alike scholarship portal; type the real address by hand |
| 13 | builder (:508) | The JD in her Downloads | Career | Interview Builder | Turn a job description into a rubric where every line cites its source sentence; learner can drop "Tally" | Keep/remove chip, mentor approval pending (in person) |
| 14 | interviewer (:552) | The interview before the interview | Career | Interviewer | Mock interview on approved rubric, one probe on vague answer, line-by-line report not a score | 5 Q&A beats with voice HUD, one follow-up probe, report Strong / Building / Not assessed |
| 15 | dash (:601) | What she has actually learned | Surface | My Progress dashboard | Learner model made visible; mentor view is a separate document; export or delete | Mastery chart, skill tree, retention bars, learner view vs mentor view toggle |
| 16 | settings (:629) | Everything here is a switch | Surface | Settings app | Every sensor is a switch; interrupt policy; quiet hours (she becomes an "ember"); voice/wake word; mentor sharing; privacy | Walks 6 settings tabs |
| 17 | arch (:659) | How it runs, and where it stops | Surface | Architecture screen | Offline stack: wake word, ASR, local LLM, TTS, perception, learner model; capabilities she is never given | Scrolls through stack, red "no network" line, deny card |

Note the product-tour framing: scenes 1, 2, 8, 9, 10, 13-17 demo capabilities (companion behaviour, learner model, career) that are mostly P1/P2 or out of scope in our build (see docs/DECISIONS.md: LLM, wake word, free questions deferred).

Mapping to ours (see section 3): only demo 3, 4, 6, 11, 12 and 5 have a real safety/AI counterpart in our s06, s14, s13/s12, s01, s07, s16.

### 1.2 Simulated OS (js/os.js, css/os.css, index.html:34-95)
- Full Windows 11 lookalike: wallpaper, left-column desktop icons (Recycle Bin, This PC, Sandesh chat, Scenarios, Next scenario, then 7 "Saarthi" family icons: Saarthi Browser, Ella English, Digital Literacy, Journey Map, My Progress, Interview Builder, Interviewer) (js/content.js:110-125, os.js:38).
- Draggable, minimisable, maximisable windows with z-order and taskbar entries (os.js:192-312); centred Win11 taskbar with Start, Search, 4 pinned apps (Explorer, Browser, Store, Mail), running apps, tray (Saarthi mark, wifi/volume/battery, clock), Start flyout with app grid and quick-settings flyout (os.js:94-176).
- Toast/notification layer (os.js:313), "spotlight" dim-mask with ring coachmark over any selector (os.js:328), "word of the day" desktop widget top-right (os.js:63), quiet-hours mode (`OS.quiet`), offline toggle that kills the wifi icon.
- Apps (js/apps.js): Saarthi Browser (YouTube lookalike with caption track, feed page, look-alike gov portal, fake download page, signup form), Files/This PC, Sandesh chat, PuchoAI chatbot, Quiz card, Typing booster (key heatmap), Settings (tabs nudges, interrupt, voice, mentor, privacy), My Learning dashboard, Architecture, Recycle Bin, Ella English (pronunciation score), Digital Literacy course list, Journey Map, Interview Builder, Interviewer, Scenarios picker.
- Presenter chrome: bottom "Voice HUD" strip with wake-word waveform canvas, transcript lines (SYSTEM / SAARTHI / learner), "Hold to talk" button and "Audio: on/off" toggle (index.html:98-115, os.js:372-450).

### 1.3 Saarthi character and behaviour (js/saarthi.js, css/saarthi.css)
- Character: abstract purple dome with two pill ears, two ink dot eyes with glints, U-mouth. No human features. Geometry copied from the Ella mobile mascot spec (saarthi.js:3-12). Seven states: idle, listening (rings), thinking (bars replace eyes), speaking (wide mouth), celebrating (squash-hop + sparks), concerned (small mouth, lean), sleeping (quiet hours "ember"). Poke squish on click. Halo + shadow.
- Speech bubble with: kicker ("03 . THE SMS THAT ALMOST WORKED"), typed-out line with *emphasis* (bold), optional "gloss" second line, answer "chips" (canned spoken replies), and a hairline timer bar that shows autoplay countdown (saarthi.js:140-185).
- Docks left/right/centre, can "tuck" away, and has an "All on this laptop" offline chip under her (index.html:68).
- Ruko: used as a spoken word, not a full-screen takeover: "Ruko. Mat chhuo." with concerned face, spotlight ring on the offending element (the SMS, the Aadhaar field, the URL, the .exe row), and for Aadhaar the send is blocked. No hand icon, no beep. Warning nudge "ignores the interrupt policy" and is switchable.
- Pointer: no moving pointer; the spotlight/coachmark (dim + pink ring on target) plays the role (os.js:328). Chat bubble tail points at her.
- Hints: none as buttons. Teaching is in the gloss line and in chips; wrong answers are handled by rewind-to-source (hero) or a kind restatement.
- Voice: browser speechSynthesis, prefers hi-IN female voice then en-IN (audio.js:70-85); queued so lines never overlap; autoplay waits for her to finish before advancing (`whenQuiet`); learner lines voiced in a second voice or pitched-up; PTT button simulates learner speaking the first chip.

### 1.4 Hinglish handling (js/hinglish.js)
- All Saarthi lines are Hinglish in Latin script (readable by learners who type that way). Before TTS, a ~600-entry word map swaps Hindi words to Devanagari and leaves English words, file names, URLs alone; a "SHARED" set of ambiguous words (is, do, hi, par, ban...) only converts when the line already contains an unambiguous Hindi word. Bubble keeps Latin script.
- UI and some labels bilingual (Devanagari in word-of-day: फ़ोल्डर). Settings include ui/speak/read language choices (content.js:394).
- Ours is the opposite model: separate pure-Hindi (Devanagari) and English strings per node, `Text = {en, hi}` (docs/SCREENS.md:6), no Hinglish register at all.

### 1.5 Audio (js/audio.js)
- Browser TTS (above) + Web Audio synthesised tones: chime, alert, "next" arpeggio, sparkle on celebrating, tap. Audio unlocked by the Start click; global on/off toggle.
- Ours: Piper/whisper.cpp sidecars (docs/SPEECH.md) with browser voice fallback, a single Ruko beep (ours:apps/desktop/src/config.ts:11-14, services/beep.ts). No sound design for correct answers/notifications.

### 1.6 Charts / dashboard (js/charts.js, apps.js:698 Dash, content.js:334-376)
Metrics shown to the learner: (a) mastery over 8 weeks, 2 series (digital literacy 14->68, AI literacy 3->44); (b) skill tree of 12 skills with mastery 0-1 and levels New/Shaky/Growing/Solid (Files & folders, Keyboard, What a URL is, Safe downloads, Password sense, Spotting a scam, Money & UPI, Real or AI-made?, What AI can't know, Asking AI well, Guarding my data, Judging an answer); (c) predicted-recall (retention) bars per concept with taught date and checks; (d) weak-keys heatmap for typing; (e) wpm; (f) a "mentor view" toggle showing a different, topic-only document. Palette: purple #9347dd and green #68b506 categorical pair, purple ordinal ramp; direct labels; table view behind charts. Also Journey Map (goal "data-entry ka kaam", 6 stages with dates) and Digital Literacy course ladder (6 modules with %).
- Ours: no charts. "What I learned" is a list of passed stories' key lessons (ours:apps/desktop/src/screens/Learned.tsx); Home shows "n of 17 done" bar and badges (Home.tsx:160-175); facilitator has learner detail/export (ours:apps/desktop/src/facilitator/LearnerDetailView.tsx) but no skill model.

### 1.7 Keyboard and autoplay (js/engine.js:112-135, 146-190)
Boot: Enter/Space starts. Then: Right arrow/Space next beat, Left previous (replays scenario from top), A or P pause/resume autoplay, N next scenario, S open Scenarios app, R restart, ? help sheet, Esc close, 1-9 jump to scenario. Taskbar lightbulb button and desktop "Next scenario" icon skip to next story. Autoplay is ON by default: each beat dwells by `hold` or by reading time (900 ms + 165 ms/word, clamp 1.4-7 s) and waits for her speech to end; beats with `wait: true` stop for a chip click. After each story: "Bas, itna hi. Aage?" with Next/All-scenarios chips; auto-chains to the next story. Wrong-answer branching inside the hero story uses `insertAfter`.
- Ours: Demo mode = Ctrl+Shift+D on Welcome; picker with checkboxes, autoplay with 3.5 s captions / 3 s choice pause picking the safe option; Space pause, Right/Left, R, Esc (ours:apps/desktop/src/config.ts:76-80; screens/Demo.tsx:18-199). Good parity on mechanics. Missing vs demo: 1-9 jump, N, S picker, ? help, ending chips, speech-aware pacing (ours is timer-only: DEMO_ADVANCE_MS 3500), Enter-to-start title card, per-beat dwell by length.

### 1.8 Visual style (css/tokens.css, css/os.css, css/saarthi.css)
- Brand from NavGurukul's Ella app: purple #9347dd (deep #7e3cbe, soft #c9a8ee, lilac #ede2fa / #f5eefd), pink #ff3181 (alarm/emphasis), green #68b506 (good, ink #4a7f04), orange #ff7a00 (warning), ink #262626, app background pale green #f3f9eb, dark chrome #2a1145 / #3d1a63, boot background deep purple radial gradient #1b0d2c.
- Fonts: Baloo 2 700/800 (display and Saarthi's voice, carries Devanagari), Synonym 500/600/700 (UI); host OS in Segoe UI and neutral greys with --os-accent #0067c0 so Saarthi is visibly an overlay (tokens.css:76-156). Mono labels (Menlo) with tracked-out uppercase "meta" tags and pills. Pill buttons (radius 999), 6/10/14/20/28 px radii, soft purple shadows, spring easing, `prefers-reduced-motion` respected. No emoji anywhere (SVG line icons).
- Layout: 1366x768-ish full-bleed fake Windows 11 desktop; windows centred; Saarthi bubble bottom-right/left; word-of-day top-right; bottom 62 px purple Voice HUD bar under the taskbar.
- Ours: warm cream #fff6e8 background, teal #0f8b8d primary, amber #f59e0b accent (ours:apps/desktop/src/styles.css:3-15), system sans with Devanagari fallback, emoji used for icons (🛡️💡🧠⚙️👥🏅✋), big-button two-column app with a 320 px right dock; high-contrast theme.

## 2. Our product, as observed (screens in our-shots/)
- 01-welcome, 02/03 wizard (language, avatar from 8 animals, name), 04 intro slides, 05/06 pre-check quiz of 10, 07/10 player, 08 stories list (sequentially locked: story n+1 locked until n passed), 09 home, 13-16 demo mode.
- Saarthi is a human girl illustration (kurta, braid, flower clip, bindi) in a right-side dock with a speech bubble and replay button (ours:apps/desktop/src/components/Saarthi.tsx:7-79). Practice screens are simplified 2D mock-ups (browser frame with 3 red dots, chat card, UPI, AI chat, mail, file manager) in a card (ours:components/sim/*.tsx, 45-75 lines each). There is no Windows-like shell, no windows/taskbar around them.
- Ruko is a full-screen "✋ Ruko!" overlay of 1.2 s with a 660 Hz beep (ours:components/RukoOverlay.tsx, config.ts:11-14), followed by a 3-option choice (one `safe`), then explain, practise, done with badge.
- Pointer ring: pulsing ring around real UI targets, in the practice desktop and in a separate always-on-top overlay window for the real Windows desktop (ours:components/PointerRing.tsx; apps/desktop/pointer.html; docs/ARCHITECTURE.md:69,94). Demo has only a fake spotlight inside its simulation.
- Task flow ("What do you want to do?" free-text -> 30 guided tasks with Windows 11 adapter) with stuck help, off-track, resume, memory/privacy screen, facilitator (password, learners, export, updates), signed content/app packs, offline voice pack, bilingual en/hi with TTS and push-to-talk (ours:screens/Home.tsx:110-135, TalkButton.tsx, facilitator/*, docs/UPDATES.md, docs/SPEECH.md).

## 3. Story-by-story comparison

Legend: MATCH (same topic and lesson), PARTIAL (same topic, different framing/app), NONE.

Our list (packages/content/scenarios): s01 Make a strong password (browser), s02 Leaving a shared laptop (desktop), s03 A free app on the internet (browser), s04 A pen drive from a friend (file-manager), s05 A scary virus warning (browser), s06 A message asks for your OTP (chat), s07 An email with a link (mail), s08 A job that asks for money (chat), s09 A request to get your refund (upi), s10 Posting a photo (browser), s11 A stranger asks about you (chat), s12 What is AI? (ai-chat), s13 When AI gives a wrong answer (ai-chat), s14 Private details and a chatbot (ai-chat), s15 A voice that sounds like family (chat), s16 AI helps with your CV (ai-chat), s17 A mixed day (desktop capstone).

| Demo # / id / title | Closest ours | Verdict | Differences |
|---|---|---|---|
| 1 morning "She opens the laptop" | none (ours: Home greeting only) | NONE | No word of the day, no morning booster, no "she gets out of the way" idle behaviour |
| 2 watch "The video that was washing over her" (hero) | none (closest: s09 UPI refund covers the same "PIN = money out; collect request = you pay" lesson but as a UPI app mock) | NONE (lesson overlaps s09) | Demo hero is video-comprehension with caption reading and rewind-to-caption; we have no video/caption feature |
| 3 scam "The SMS that almost worked" (KYC SMS) | s06 "A message asks for your OTP" (chat) | PARTIAL, strongest match | Demo asks for UPI PIN + fake URL + 24h deadline (3 red flags, Ruko, report/block); ours asks for a 6-digit OTP with 10 minute deadline, 1 flag. Demo teaches domain reading as part of it |
| 4 pii "The Aadhaar she was about to paste" | s14 "Private details and a chatbot" (ai-chat) | MATCH | Same lesson. Demo blocks the send mid-typing and offers a redacted version that still works; ours is a choice node |
| 5 prompt "Asking the machine properly" | s16 "AI helps with your CV" (partial) / s12 | PARTIAL | Demo teaches the 3-part prompt (who/for whom/how long) and "fix the question not the answer"; ours s16 teaches "use AI as a helper, keep facts your own". Prompting skill is not taught in ours |
| 6 knows "What the machine cannot know" | s13 "When AI gives a wrong answer" + s12 "What is AI?" | MATCH | Same lesson (confident but invented). Demo scenario: exam result; ours: check with second source |
| 7 files "Where did my certificate go?" | none as a story; covered by guided tasks (files.create-folder, files.move-file, etc.) and s04 (pen drive, files) | NONE as story | Demo flags a risky .exe and teaches folder metaphor and Ctrl+Shift+N |
| 8 typing "Sixty seconds while the kettle boils" | none | NONE | No typing booster in ours |
| 9 recall "Three days later, at the right second" | none (ours: memory/learned screens only, no triggered recall) | NONE | Needs perception of live browser; ours has no relevance-triggered recall. Overlaps s03 content (don't run unknown .exe) |
| 10 offline "The Wi-Fi dies. She does not." | none (offline is a product property; ours works offline but no story) | NONE | Wi-Fi troubleshooting not covered. We have e2e/tests/offline.spec.ts but nothing learner-visible |
| 11 password "The same password, for the fourth time" | s01 "Make a strong password" | MATCH | Demo: reused password + passphrase + per-site word, she refuses to store it. Ours: choose the long passphrase option; also "never the same twice" |
| 12 url "Reading an address like a sentence" | s07 "An email with a link" (partial) | PARTIAL | Demo teaches the "last two parts before first slash" rule on a look-alike gov portal and "https != safe"; ours checks sender and real address in an email |
| 13 builder "The JD in her Downloads" | none | NONE | Career/interview features out of our build |
| 14 interviewer "The interview before the interview" | none | NONE | Career/interview features out of our build |
| 15 dash "What she has actually learned" | none (ours: Learned/Memory/Home progress, facilitator export) | NONE | No skill tree/mastery/retention charts, no mentor-view preview |
| 16 settings "Everything here is a switch" | none as story (ours has a real Settings screen: language, voice rate, text size, audio, high contrast, ours:screens/Settings.tsx) | NONE as story | Demo has nudges/interrupt policy/quiet hours/mentor sharing; ours does not |
| 17 arch "How it runs, and where it stops" | none | NONE | Architecture/privacy explainer not in the product |

Our stories with NO demo counterpart: s02 Leaving a shared laptop, s03 A free app (partial: demo recall scene mentions .exe), s04 A pen drive, s05 A scary virus warning, s08 A job that asks for money, s10 Posting a photo, s11 A stranger asks about you, s15 A voice that sounds like family (deepfake), s17 mixed-day capstone. The demo's settings content mentions "Possible AI-generated media" as a nudge (content.js:386) and a skill "Real or AI-made?" (content.js:343) but has no scene for it.

Overall: demo -> ours counts: 2 clear matches (4->s14, 6->s13/s12, plus 11->s01 = 3 matches), 3 partial (3->s06, 5->s16, 12->s07), 11 with no safety-story counterpart. The two lists cannot be reconciled by renaming; the product owner needs to say which list is authoritative.

## 4. Features the demo has that we lack (with importance)

1. OS-like shell: Windows-11 lookalike desktop with draggable windows, taskbar, tray and notification toasts around every scenario (os.js, os.css). Ours: flat card inside our own app (components/sim/*, 45-75 lines each). The "feels like the real laptop" effect is gone.
2. Saarthi character: abstract purple dome mascot with 7 emotional states, halo, sparks, poke squish, tuck/dock, quiet-hours ember (saarthi.js). Ours: a static human-girl illustration with only a mouth swap (Saarthi.tsx:7-60). Not the same character as the Ella mobile app.
3. Ruko as an in-context interrupt: spotlight ring on the exact element + concerned face + (for PII) blocking the action before it happens, red flags explained one by one. Ours: generic full-screen hand overlay then 3-option quiz (RukoOverlay.tsx).
4. Hinglish voice/text register and Devanagari-swap TTS pre-processor (hinglish.js). Ours: pure en / pure hi.
5. Gloss line + kicker + chips + timer hairline in the speech bubble; autoplay paced by length and by speech end.
6. Spotlight/coachmark layer (os.js:328) - only matches our pointer ring conceptually.
7. Rewind-to-source on wrong answer (hero story): ours gives a re-explanation/hint instead.
8. Video comprehension (YouTube-like player, caption buffer, 3 questions) - the hero scene.
9. Word of the day widget + morning greeting booster.
10. Typing booster with weak-key heatmap.
11. Spaced recall / learner model with half-life regression, predicted recall, relevance-triggered nudges.
12. Dashboard with mastery chart, skill tree, retention bars, mentor view (learner previews exactly what the mentor sees), export/delete.
13. Settings as sensor switches: per-nudge toggles, chattiness, interrupt policy (never/idle/task), quiet hours, difficulty, mentor sharing level (summary/etc.).
14. Offline story and Architecture screen (stack table with disk/RAM numbers).
15. Interview Builder + Interviewer (JD -> sourced rubric -> mock interview with probes and Strong/Building report); Journey Map; Digital Literacy ladder; Ella English pronunciation lesson (content.js:137-230).
16. Voice HUD: wake-word waveform, live transcript lines, push-to-talk as learner, audio toggle (ours: TalkButton only).
17. Presenter-friendly controls: title card with Enter, 1-9, N, S, ?, A/P, lightbulb "Next scenario" button, end-of-story chips.
18. Branded visual system (NavGurukul purple/pink/green, Baloo 2 + Synonym, SVG icons, reduced-motion support).
19. Sound design: chime/alert/sparkle/next tones.

## 5. Things we have that the demo lacks
- Real learner profiles (animal avatars, PIN, name), language choice at first run, resume at saved step, rename/delete learners (ours:screens/Welcome.tsx, app-context.tsx, e2e/tests/rename-delete.spec.ts).
- Pre-check/post-check quiz of 10 (quiz/pre-post.json), progress bar and badges per story, sequential story unlock, "What I learned" list (Home.tsx:160-175, Learned.tsx).
- Interactive scenarios with scored choices (`safe` flag), hints, retry, skip, practise step (hint button, retry, skip in Player.tsx:198-210); demo only plays them passively and auto-picks.
- 30 guided real-Windows tasks (files, documents, apps, internet...) with step-by-step checks, pointer overlay on the real desktop, UIA/Shell adapter, stuck/off-track help, resume (packages/content/tasks, crates/saarthi-system, docs/ARCHITECTURE.md).
- Free-text "What do you want to do?" task matcher with alias/keyword lexicon (packages/content/lexicon).
- Real offline speech: Piper TTS and whisper.cpp STT as sidecars from a signed voice pack (docs/SPEECH.md); demo only uses browser TTS and fakes recognition.
- Encrypted SQLite learner store (AES-GCM, DPAPI key), memory/privacy screen ("what Saarthi remembers"), export (anonymised + opt-in names) (docs/DECISIONS.md).
- Facilitator (teacher) mode: password, learners panel, per-learner detail, USB/anonymised export, centre settings, audio check, updates (ours:apps/desktop/src/facilitator/*).
- Signed content/app update packs, by USB or online (docs/UPDATES.md).
- Accessibility: three text scales, voice rate 0.75-1.25, high-contrast theme, replay button on every caption, compact companion layout for the real-desktop guide (config.ts:28-30, e2e/tests/accessibility.spec.ts, companion-layout.spec.ts).
- Installer and Tauri shell, e2e/unit tests, content validator.

## 6. Visual and UX differences that matter
- Character: demo dome mascot vs ours human girl. Ruko moment: demo is a calm in-context spoken "Ruko. Mat chhuo." with spotlight; ours is a full-screen ✋ takeover plus beep. Pointer: demo spotlight (dim + pink ring) vs ours pulsing ring (ours is the better real-desktop mechanism; the look could adopt the demo's dim-mask spotlight).
- Layout: demo is full-bleed desktop with floating Saarthi; ours is a card UI with a fixed 320 px right dock.
- Palette/fonts: purple/pink/green + Baloo 2/Synonym vs cream/teal/amber + system fonts. Emoji vs SVG icons.
- Tone: demo Hinglish, gentle, never-scolding, "she does not ask twice", no streaks; ours bilingual strings, quiz-like choice nodes and badges (progress/streak-ish gamification: "n of 17 done", badges, locked stories). The demo explicitly argues against locks/streaks (scenarios.js:351, content.js:464 "no streak guilt").
- Pacing: demo is passive-by-default (autoplay); ours is learner-driven with Demo mode as a side feature.

## 7. Real brands, phone numbers, domains

Demo (do not copy these):
- Brand names used as themselves: Windows 11 UI and "Segoe UI" font name (tokens.css:128-129, "Windows and YouTube are mocked as themselves, for an internal demo" apps.js:3), the YouTube logo SVG and name (content.js:70-72, apps.js:43-63, "youtube.com/watch?v=..." URL, scenarios.js:81), "Edge" in Start grid (os.js:~105), Windows Start logo colours (index.html:79), "Roboto" font reference in the YouTube logo, "Chrome" mention, "SBI Manager" (scenarios.js:484), "NPCI" and "UPI" (content.js:243, many), "Aadhaar" and "PAN" (13+ uses), "Tally ERP" (content.js:199, scenarios.js:526), "Bihar School Examination Board" (scenarios.js:255), "Indore" and "Vijay Nagar" place names, "Bihar", NavGurukul and "Ella" (their own product), "Sama".
- Model/tool names (fine technically, but they are third-party marks/projects): Qwen3, Gemma 3, Whisper/whisper.cpp, Vosk, Piper (voices "hi_IN-rohan-medium"), openWakeWord, llama.cpp, Moonshine (content.js:401-460).
- Phone numbers: partially masked "+91 7X XXX XX412" (apps.js:453); the "1800" hits in scenarios.js:173,289 are just `hold: 1800` timings, not phone numbers. No complete real phone numbers. The demo does contain a fake Aadhaar-style number "4821 7734 9015" and account "00291100047" (scenarios.js:175) - invented, but do not copy.
- Domains: invented but plausible: prayaasbank.kyc-verify.co (scenarios.js:134), kyc-verify.co, free-pdf-tools-fast.xyz (apps.js:358), scholarship.gov.in.verify-portal.co and verify-portal.co (apps.js:339), scholarships.gov.in (scenarios.js:494; this is the real-looking government domain pattern, `scholarships.gov.in` is a real government site in reality), sandeshfeed.in, puchoai.com, skillsetu.org, example.in, youtube.com. Seven external reference URLs to blogs/communities in content.js:453-459 (infina.so, onresonant.com, ailocalcheck.com, codersera.com, piperhub.org, community.home-assistant.io, blog.platypush.tech). Invented brands per content.js:3: Prayaas Bank, PuchoAI, Sandesh, SandeshFeed, Paisa Samjho, Cyber Suraksha Hindi, Digital Gyaan, Skillsetu, Shree Logistics.
- Names: "Pooja", "Sunita didi" (also "Sunita Devi" in ours s01 - fine).

Ours (needs fixing):
- ours:packages/content/scenarios/s06-bank-otp.json:27,50 sender "SBl-Alert" (lower-case L in place of I, imitating State Bank of India's SMS header; also used in s07-phishing-email.json and s17-capstone-mixed-day.json: grep "SBl"). Replace with an invented bank name.
- Phone numbers "+91 90000 ..." in s08, s11, s15 (obviously dummy but should be checked to confirm they are not allocated numbers; use 555-style/clearly fake pattern or "XXXXX").
- Domains: "sh0pkart-offers.xyz" in s07 (lookalike of a real retailer name; replace), "social.example.com" and "mail.example.com" (reserved example domain: fine).
- "Aadhaar", "UPI", "OTP", "Windows" are generic/needed; ok.

## 8. Recommended work orders (ordered)

1. Product-owner decision on story list: adopt demo's 17 (product tour) vs keep ours (safety curriculum), or define a hybrid. If hybrid: keep ours as interactive learning, port demo scenes 3, 4, 5/6, 11, 12 as improved/extra content, and keep tour scenes for Demo mode only.
2. Character and visual identity: replace girl illustration with the dome mascot with 7 states; adopt tokens.css palette and fonts; replace emoji with SVG icons.
3. OS shell for the practice/demo screens (draggable windows, taskbar, tray, toasts) around existing sim apps.
4. In-context Ruko: spotlight + concerned state + optional blocking, in addition to the full-screen takeover; add red-flags-one-at-a-time pattern.
5. Hinglish register + TTS Devanagari swapper (port hinglish.js word map, ~600 words, for hi voice).
6. Demo mode parity: 1-9/N/S/?/A, title card, end-of-story chips, speech-aware pacing, gloss line.
7. Content fixes for brand/lookalike names (section 7).
8. Longer-term (P1/P2): learner-model dashboard (mastery, skill tree, retention, mentor view), settings-as-switches, typing booster, spaced recall, video comprehension, offline/architecture explainers, interview builder/interviewer.
