# Building and running Saarthi

## Everyday development (any OS)

```
pnpm install
pnpm --filter @saarthi/desktop dev      # browser build: practice desktop only, MockAdapter, localStorage
pnpm run ci                              # typecheck, lint, tests, content, offline check, Rust tests/lint,
                                         # Windows cross-check, native self-test, e2e
```

## The desktop shell (Tauri 2)

Prerequisites: Rust (stable), Node 20+, pnpm 10. On Linux also the WebKitGTK 4.1 dev packages
(`libwebkit2gtk-4.1-dev`, `libgtk-3-dev`, `libayatana-appindicator3-dev`, `librsvg2-dev`).

Run the real shell with hot reload (starts Vite on :5173 first):

```
pnpm tauri dev
```

On Linux the shell runs with file checks only (UI checks answer "unknown"); the real learner-facing
behaviour (UI Automation, Explorer, DPAPI) exists only on Windows 11.

Native self-test (no window, throw-away data directory, used by CI):

```
pnpm desktop:self-test      # prints SELF-TEST OK
```

## Building the Windows installer (on a Windows 11 machine)

Prerequisites, once:

1. Rust with the **MSVC** toolchain (`rustup default stable-x86_64-pc-windows-msvc`) and the
   "Desktop development with C++" build tools from Visual Studio Build Tools.
2. WebView2 runtime. It is preinstalled on Windows 11; the installer does not bundle it.
3. Node 20+ and pnpm 10 (`corepack enable`).

Then, from the repository root:

```
pnpm install
pnpm tauri build
```

The NSIS installer is written to `target\release\bundle\nsis\Saarthi_<version>_x64-setup.exe`. It installs
per user (`installMode: currentUser`), so it needs no administrator rights. The app version comes from
`apps/desktop/package.json` (`tauri.conf.json` reads it); change it there only.

Smoke test on the laptop: start Saarthi and create a learner. For the native self-test run
`cargo run -p saarthi-desktop -- --self-test` from a terminal (a release `.exe` has no console, so it prints nothing).

## How CI checks Windows code without Windows

The Linux CI machine installs `gcc-mingw-w64-x86-64` and the Rust target `x86_64-pc-windows-gnu`, then runs

```
pnpm rust:windows-check     # cargo check --workspace --target x86_64-pc-windows-gnu
```

This compiles every `#[cfg(windows)]` path (DPAPI, UI Automation, Shell COM, removable drives) but
cannot run it. Behaviour on Windows must be tested by hand: see `crates/saarthi-system/WINDOWS-TESTING.md`.

## Icons

`apps/desktop/src-tauri/app-icon.svg` is the source of the placeholder mark. Regenerate the icon set with
`pnpm tauri icon src-tauri/app-icon.svg` run inside `apps/desktop` (then delete the generated `android/` and `ios/` folders).

## Updating the trusted signing key

`apps/desktop/src/trusted-keys.ts` is empty: until the production public key is added, the app refuses
every update pack. See the comment in that file.
