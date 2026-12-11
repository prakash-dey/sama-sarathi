# Simulated app screens (scenario `node.screen` props)

Owned by the reviewer. Content (`packages/content/scenarios`) and the UI (`apps/desktop/src/components/SimApps.tsx`)
both follow this. The validator checks each scenario's screens against its app's shape.

**Text fields:** every text a learner reads is `Text = string | { "en": string, "hi": string }`.
Use the `{en, hi}` form for anything in a sentence; a plain string only for things that are the same in
both languages (phone numbers, URLs, brand-like names). A UPI `amount` is bare digits (`"4,500"`): the app adds the ₹ once, so content never says "Rs" or "₹".

Each scenario has one `app`; every node's `screen` (optional) uses that app's shape. A node without
`screen` keeps showing the previous screen.

| app | shape |
|-----|-------|
| `chat` | `{ contact: Text, contactNumber?: string, verified?: boolean, messages: [{ from: "contact" \| "me", text: Text, attachment?: { kind: "image" \| "audio" \| "video" \| "file", label: Text } }] }` |
| `mail` | `{ from: Text, fromAddress: string, subject: Text, body: Text, link?: { text: Text, href: string }, attachment?: { name: string } }` |
| `browser` | `{ url: string, title: Text, secure?: boolean, body?: Text, fields?: [{ label: Text, value: string, secret?: boolean }], button?: Text, popup?: { title: Text, body: Text, phone?: string, button: Text } }` |
| `upi` | `{ payee: Text, payeeId: string, amount: string, requestType: "collect" \| "pay", note?: Text, pinPrompt?: boolean }` |
| `ai-chat` | `{ assistantName: string, messages: [{ from: "learner" \| "assistant", text: Text }], draft?: Text, aiLabel: boolean }` |
| `file-manager` | `{ location: Text, items: [{ name: string, kind: "folder" \| "file" \| "app" \| "drive", warning?: boolean }], dialog?: { title: Text, body: Text } }` |
| `desktop` | `{ wallpaper?: "default" \| "plain", notification?: { app: Text, title: Text, body: Text }, lockScreen?: boolean, windows?: [{ title: Text }] }` |

The capstone (#17) may use `desktop` and switch apps per node by putting `"app": "<app>"` inside `screen`
(the only place a node may override the scenario app).

## Ruko target (`rukoTarget`)

Any screen may carry `rukoTarget: string`. On a node with `interaction.ruko: true` the UI draws a pulsing ring round that
element (and the "Ruko" caption outside the window). Without it the app falls back to a fixed rule, listed last. The
validator rejects a target the screen does not have (e.g. `link` on a mail without a link).
Counting is from 0. Sim apps mark the element with the attribute `data-ruko-target`.

| app | valid `rukoTarget` values | fallback rule |
|-----|---------------------------|---------------|
| `chat` | `contact` (the header), `message:<n>`, `attachment` (the message that carries one) | the message with an attachment, else the last one from the contact |
| `mail` | `sender`, `subject`, `body`, `link`, `attachment` | link, else attachment, else sender |
| `browser` | `address`, `body`, `field:<n>`, `button`, `popup` | popup, else the first secret field, else the button, else the address |
| `upi` | `payee`, `amount`, `actions` (collect requests only), `pinPad` (needs `pinPrompt`) | pin pad, else actions, else amount |
| `ai-chat` | `draft`, `message:<n>` | the draft, else the last learner message |
| `file-manager` | `item:<name>` (exact item name), `dialog` | the first item with `warning`, else the dialog, else the first item |
| `desktop` | `notification`, `lock`, `window:<n>` | notification, else lock, else window 0 |
