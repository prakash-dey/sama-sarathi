# Windows 11 manual test checklist (saarthi-system)

The Windows code compiles in CI but has never run on a real PC. Every check below must be performed
once on a Windows 11 laptop in **English** and once with the display language set to **Hindi**
(Settings > Time & language > Language & region > Windows display language, then sign out and in).
Target: each check flips to the expected result within 1 second of the action, accuracy 98% or better.

## Setup

1. Install Rust (stable, MSVC toolchain) and clone the repo.
2. Create `checks.json` (examples are given per section) and run
   `cargo run -p saarthi-system --example probe -- checks.json` (add `hi` as the second argument on Hindi Windows).
3. The probe prints `PASS` / `FAIL` / `UNKNOWN` per check every second, plus `event:` lines for file changes
   and app switches. `UNKNOWN` always carries a short reason; note it down. Absolute paths must never appear.
4. Run the probe from Windows Terminal, then click away to other apps: the probe keeps printing.

Record for each row: language, expected, actual, time to flip, notes.

## 1. appActive

`[{"kind":"appActive","app":"file-explorer"},{"kind":"appActive","app":"notepad"},{"kind":"appActive","app":"edge"},{"kind":"appActive","app":"settings"},{"kind":"appActive","app":"taskbar"}]`

| Action | Expected |
|---|---|
| Click an Explorer window | file-explorer PASS, others FAIL with `active app file-explorer` |
| Click Notepad | notepad PASS |
| Click Edge | edge PASS |
| Open Settings (Win+I) | settings PASS (it is hosted in ApplicationFrameHost; must not say `unrecognised`) |
| Open Calculator | all FAIL (calculator is a known app but not in this list) |
| Click the taskbar empty area | taskbar PASS |
| Click Windows Terminal | all FAIL with `active app unrecognised` |

Also watch the `event:` lines: one `appActive` event per switch, none repeated while the window stays in front.

## 2. folderShowing and selected

`[{"kind":"folderShowing","app":"file-explorer","folder":"documents"},{"kind":"folderShowing","app":"file-explorer","folder":"desktop"},{"kind":"folderShowing","app":"file-explorer","folder":"downloads"},{"kind":"selected","in":"documents","itemType":"file","captureAs":"fileName"},{"kind":"selected","in":"documents","itemType":"folder"}]`

| Action | Expected |
|---|---|
| Open Explorer, click Documents in the left pane | documents PASS, others FAIL `file-explorer showing documents` |
| Documents when OneDrive backup of Documents is on (path under OneDrive) | still PASS for documents |
| Click Desktop, Downloads | the matching row passes |
| Open a subfolder of Documents | all folderShowing FAIL `file-explorer showing another folder` |
| Open a second tab (Ctrl+T) in Documents, then switch tabs | result follows the visible tab |
| Open Notepad | all FAIL `file-explorer is not in front` |
| In Documents click a file | file row PASS with `captured={"fileName": "<real name incl. extension>"}` even when "File name extensions" is hidden |
| Click a folder | folder row PASS, file row FAIL |
| Click empty space | both FAIL `nothing selected in documents` |
| Select several files | the first selected is captured |
| Click "This PC" or "Home" | all UNKNOWN or FAIL, never a crash |

## 3. uiVisible and locate

The probe only does `evaluate`. For `locate`, use the desktop app overlay, or temporarily print
`watcher.locate(...)` in the probe (not part of this checklist unless the pointer overlay exists).

`[{"kind":"uiVisible","target":{"role":"button","name":{"en":"Start","hi":"प्रारंभ"},"app":"taskbar"}},{"kind":"uiVisible","target":{"role":"menuitem","name":{"en":"Rename","hi":"नाम बदलें"},"app":"file-explorer"}},{"kind":"uiVisible","target":{"role":"button","name":{"en":"OK","hi":"ठीक है"}}}]`

| Action | Expected |
|---|---|
| Nothing special open | Start (taskbar) PASS even while another app is in front; Rename FAIL `element not visible` |
| Right-click a file in Explorer | Rename is a context menu item: PASS only if the context menu is the foreground window; note whether it is found |
| Open any dialog with an OK button, focus it | OK PASS |
| Hindi Windows: same steps | Labels differ per Windows version; if a Hindi label does not match, copy the exact name from Accessibility Insights (Inspect) and report it so content can be fixed. The English fallback label is tried second |
| Open a heavy page in Edge and search an element | answer within about 0.5 s or UNKNOWN `searching the window took too long`, never a hang |
| An element scrolled out of view | FAIL (off-screen elements do not count as visible) |

Check pixel accuracy with Accessibility Insights: the rectangle returned by `locate` must equal the
element's BoundingRectangle in physical pixels at 100%, 125% and 150% display scaling, on a second
monitor if available. The host process must be per-monitor DPI aware (the Tauri shell is; the probe
example is not, so at scaling above 100% probe numbers can be scaled).

## 4. File checks (all platforms; run on Windows too)

`[{"kind":"created","in":"documents","itemType":"folder","captureAs":"folderName"},{"kind":"created","in":"desktop","itemType":"file"},{"kind":"renamed","in":"documents","itemType":"file","captureAs":"newName"},{"kind":"exists","in":"documents","name":"Photos","itemType":"folder"},{"kind":"deleted","in":"documents","name":"Old.txt","itemType":"file"}]`

Start the probe, then:

| Action | Expected |
|---|---|
| Documents: New > Folder, name it `Photos` | created(documents, folder) PASS captured `Photos`; (during typing the name Explorer first creates "New folder" and then renames: after Enter the capture must be the final name through the `renamed` event, and `created` captures "New folder"; note exactly what is observed and report) |
| Same on Desktop with a new text document | created(desktop, file) PASS |
| Created a folder on Desktop while created(documents) is checked | FAIL `folder "X" created in desktop` |
| Rename a file in Documents (F2) | renamed PASS captured with the NEW name; exactly one `renamed` event |
| `exists` Photos | PASS while it exists, FAIL `Photos not found in documents` otherwise |
| `deleted` Old.txt: with the file present | FAIL `Old.txt still in documents`; after Delete (to Recycle Bin) PASS within 1 s |
| Save from Word / Notepad into Documents | created PASS; no `~$...` or `.tmp` names appear in events |
| Move a file from Desktop into Documents with drag and drop | `created` in documents (and `deleted` in desktop) |
| Documents redirected by OneDrive | all of the above still work |

## 5. setting

`[{"kind":"setting","key":"audio.volume","equals":50},{"kind":"setting","key":"audio.muted","equals":true},{"kind":"setting","key":"wifi.connected","equals":true},{"kind":"setting","key":"display.language","equals":"hi-IN"}]`

| Action | Expected |
|---|---|
| Set the volume slider to 50 | audio.volume PASS (49 to 51 accepted); other values FAIL `audio.volume=<n>` |
| Mute / unmute | audio.muted flips |
| Wi-Fi connected / turn Wi-Fi off / airplane mode | wifi.connected flips; with no Wi-Fi adapter UNKNOWN or FAIL, never a crash |
| `display.language` | UNKNOWN `setting display.language is not supported yet` |
| No audio device (disable it in Device Manager) | audio.* UNKNOWN with a reason |

## 6. Robustness

- Run the probe for 30 minutes while using the PC normally: no crash, memory stable, CPU near 0%.
- Lock the screen / switch user: checks answer FAIL or UNKNOWN, no hang; they recover after unlock.
- Run Explorer as a different elevated app in front (Task Manager as administrator): appActive answers
  `unrecognised`/UNKNOWN, no crash (UI Automation cannot read elevated windows from a normal process).
- Kill `explorer.exe` and let it restart: folderShowing recovers.

## Not covered yet

- Learner input events (`SystemEvent::LearnerInput`): need global mouse/keyboard hooks.
- display.language and other settings keys.
