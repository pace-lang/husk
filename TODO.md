# Husk & Paceman TODO

Tracked bugs, roadmap features, optimizations, and test gaps for `packages/husk` and the flagship **Paceman** app (`packages/husk/example`).

---

## Husk Framework

### Features & Improvements

- [ ] **F1 — Native backends for macOS (`WKWebView`) and Windows (`WebView2`)** (`src/platform/factory.pace`)
  - Done:
    - Flat C ABI header: `native/husk_native.h` (including ABI-safe `husk_native_config_*` / `husk_native_callbacks_*` builders)
    - macOS ObjC shim: `native/husk_macos.m` (AppKit `NSWindow`, `WKWebView`, `WKURLSchemeHandler`, `WKScriptMessageHandler`, `NSStatusItem` tray)
    - Windows C++ shim: `native/husk_windows.cpp` (Win32 `HWND`, `WebView2` COM, `WebResourceRequested`, `WebMessageReceived`, `Shell_NotifyIconW` tray; captures init settings by value across async WebView2 creation)
    - Build script: `native/build.sh` -> `native/libhusk_native.a`
    - Shared Pace FFI + backend: `src/platform/native/ffi.pace`, `src/platform/native/backend.pace` (full config & callback wiring via builders)
    - Shared `IPC_BOOTSTRAP_JS` extracted to `src/platform/shared/ipc.pace` (auto-detects WebKit & WebView2 transports)
    - Pace compiler `@cfg(os = ...)` import gating (`pace-ast`, `pace-parser`, `pace-hir`, `pace-driver`, `pace-fmt`) and `src/platform/factory.pace` wired for Linux, macOS, and Windows
  - Remaining to finish:
    - Compile and smoke-test `native/build.sh` + sample app on macOS & Windows machines/CI.
- [ ] **F2 — Additional window events**: `onResize`, `onMove`, `onFocus`, `onBlur` (`onBeforeClose` is done)
- [ ] **F3 — Additional window/WebView controls**: `alwaysOnTop`, `skipTaskbar`, `setOpacity`, `setZoom`/`getZoom`, `openDevTools()`/`closeDevTools()`, drag-region support (`data-husk-drag-region`) for frameless windows
- [ ] **F4 — IPC ergonomics**: multi-arg bindings, TypeScript `.d.ts` definitions for `window.husk` in templates, cancellation/timeout for orphaned `_evalCallbacks` on navigation/reload, optional debug logging instead of silent `catch (_) {}` in `IPC_BOOTSTRAP_JS`, shared `IPC_BOOTSTRAP_JS` across platforms, IPC origin check
- [ ] **F5 — Custom URI scheme features**: HTTP status codes & custom response headers on `HuskAsset`, HTTP method/body/headers on `HuskSchemeRequest`, `Cache-Control` / ETag support
- [ ] **F6 — System integration**: native app/tray/context menus, single-instance lock, desktop notifications, deep-link / custom URL protocol handler registration, macOS/Windows tray backends (Linux AppIndicator tray is done)
- [ ] **F7 — CLI & bundling polish**:
  - Clean/ignore stray `example/build/bundle/paceman.db*` artifacts.
  - Decouple CLI packaging helpers (`slugifyAppId`, file copy) from Linux-only utilities for Windows/macOS builds.
  - Single-binary frontend asset embedding during `husk build`.
  - Add macOS (`.app` / `.dmg`) and Windows (`.exe` / NSIS or WiX/MSIX) bundle targets and OS-aware `husk info` checks.
- [ ] **F8 — Launcher / Spotlight-style primitives (Switchblade parity)**:
  - Global hotkey registration (`registerHotkey` / `unregisterHotkey`, e.g. `Alt+Space` / `Super+Space`): X11 `XGrabKey`, Wayland GlobalShortcuts portal / compositor binding, macOS `RegisterEventHotKey`, Windows `RegisterHotKey`.
  - Window transparency & translucent rounded corners (`transparent` config option, RGBA visual on Linux GTK3, `isOpaque = false` / `NSVisualEffectView` on macOS, DWM backdrop on Windows).
  - Launcher UX helpers built on **F2**, **F3**, and **F6**: `alwaysOnTop` + `skipTaskbar`, auto-hide on `onBlur`, and single-instance `toggle()` to summon/dismiss a resident process instantly.

### Test Gaps

- [x] **T1 — Fix `test/protocol_test.pace` fixture failure** (updated stale `paceman.svg` references to `paceman.png`)
- [ ] **T2 — Unit tests for `HuskIpcExt`** (`test/lib.pace`)
  - Covered: `bind`/`unbind` map state and closed `eval`/`emit`/`evalAsync` error paths.
  - Remaining: `_handleScriptMessage` (currently private) direct dispatch tests.

---

## Paceman (`example/`)

### Bugs & Correctness

- [ ] **E-B5 — `HttpWorker` global `_workerCtx` & double SQLite connection** (`example/src/main.pace`)
  - Uses module-global `_workerCtx` instead of actor fields and opens a second SQLite handle lazily.
  - History saves flattened `Record<string, string>` headers, losing disabled/duplicate header entries.
- [ ] **E-B6 — Frameless window missing drag region** (`example/pace.toml`, `example/web/src/components/titlebar.tsx`)
  - `decorated = false` with no window-drag region (blocked on **F3**).
- [ ] **E-B10 — Stray database files in project root & `build/bundle/`** (`example/paceman.db`, `example/build/bundle/paceman.db*`)

### Proxy & Traffic Inspector (WireTap Core)

- [ ] **P1 — Concurrent proxy connections**: Spawn a fiber/worker per accepted connection in `ProxyListenerActor.run()` so slow upstreams don't block other requests or concurrent WebSocket tunnels.
- [ ] **P2 — Streaming / chunked HTTP & SSE**: Support `Transfer-Encoding: chunked` and Server-Sent Events (`text/event-stream`) in `example/src/proxy.pace`.
- [ ] **P3 — True intercept rules (Requestly-style)**: Match by URL glob / method to mock responses (custom status + JSON body), rewrite/inject headers, or redirect to another local port.
- [ ] **P4 — Export/import proxy rules as Git-friendly JSON**
- [ ] **P5 — Line-by-line diff in Replay Diff** (highlight added/removed lines instead of raw side-by-side `<pre>` blocks)
- [ ] **P6 — Latency breakdown bar & copy as `curl` / `fetch()` / Pace `std.http`**

### API Client Features & UX

- [ ] **E-F1 — Request cancellation** (abort button while `isSending`)
- [ ] **E-F3 — Rename & delete collections**
- [ ] **E-F4 — Response search (`Ctrl+F`) & content-type-aware preview** (XML/HTML/text/image)
- [ ] **E-F5 — Body type selector** (`none`, `json`, `raw`, `form-urlencoded`) + auto `Content-Type`
- [ ] **E-F6 — Persist UI state** (open tabs, active mode, sidebar open, split layout)
- [ ] **E-F7 — Multiple named environments** (`Local`, `Staging`, `Prod`) with quick switcher in titlebar/status bar

### Optimizations & Cleanup

- [ ] **E-O3 — Duplicated row mapping & unused `listHistory` in `store.pace`**
  - Extract a shared row-to-`JsonValue` helper.
- [ ] **E-O6 — Deduplicate icon assets & update titlebar logo**
  - Switch `titlebar.tsx` from `/paceman.svg` to `/paceman.png` and remove unused `example/web/public/paceman.svg` / `example/web/src/logo.svg`.

### Tests

- [ ] **E-T1 — Unit tests** for `main.pace` helpers (`_kvMapFromJson`, `_headersToJson`), `proxy.pace` (`formatHexPreview`, HTTP request parsing, chaos drop logic), `store.pace` (FTS5, atomic deduped import, auth persistence), and `env-dialog.tsx` (`applyEnvVars`).
