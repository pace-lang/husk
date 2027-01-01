<p align="center">
  <img src="./banner.png" alt="Husk Framework Banner" width="100%" />
</p>

# husk

Lightweight desktop **WebView** framework for **Pace**, using the OS native WebView instead of bundling Chromium.

Currently supports **Linux** via WebKitGTK (`webkit2gtk-4.1` and `gtk+-3.0`).

## System Requirements (Linux)

```bash
# Ubuntu / Debian
sudo apt install libwebkit2gtk-4.1-dev libgtk-3-dev
```

## Quick Start

```pace
import husk

fn main() {
    let cfg = HuskConfig()
        .withTitle("Husk Desktop Example")
        .withSize(900, 640)
        .withDevTools(true)

    match Husk.create(cfg) {
        ok(p) => {
            let _ = p.bind("greet", (argsJson: string) -> string => {
                return "\"Hello from Pace! Received: ${argsJson}\""
            })

            let _ = p.setHtml("""
                <h1>Husk WebView</h1>
                <button onclick="window.greet('Husk').then(alert)">Call Pace</button>
            """)
            p.run()
        }
        error(err) => println("Failed to open window: ${err}")
    }
}
```

## Creating a New Husk Project

### 1. Initialize the Pace App

```bash
pace new my-app
cd my-app
```

Add `husk` and `[tool.husk]` to `pace.toml`:

```toml
[package]
name = "my-app"
version = "0.1.0"

[environment]
sdk = ">=0.3.0"

[dependencies]
husk = "0.1.0"

[tool.husk]
title = "My App"
width = 1024
height = 720
centered = true
devTools = true
backgroundColor = "#0b1120"

[tool.husk.build]
devUrl = "http://localhost:3000"
frontendDist = "web/dist/client"
spaEntry = "_shell.html" # use "index.html" for plain Vite/React
scheme = "app"
```

### 2. Add a Frontend (`web/`)

For example, with **TanStack Start + Tailwind + shadcn/ui**:

```bash
bunx --bun shadcn@latest init --preset b2BVmR63c --template start --pointer --name web --yes
```

Enable SPA mode in `web/vite.config.ts`:

```ts
tanstackStart({ spa: { enabled: true } })
```

### 3. Wire `src/main.pace`

```pace
import husk
import std.env as env

fn main() {
    let manifest = match HuskManifest.load("pace.toml") {
        ok(m) => m
        error(_) => HuskManifest()
    }

    let useDev = env.get("HUSK_DEV") == "1"

    match Husk.create(manifest.window) {
        ok(p) => {
            let _ = p.bindString("greet", (name: string) -> string => {
                return "Hello, ${name}!"
            })

            let _ = p.openApp(manifest, useDev)
            p.run()
        }
        error(err) => println("Failed to open window: ${err}")
    }
}
```

### 4. Run in Dev (HMR) or Build

With `husk` installed in `~/.pace/bin/` (see [cli/README.md](./cli/README.md)):

```bash
# Check toolchain & WebView system libraries
husk info

# Development (runs beforeDevCommand, waits for devUrl, launches with HUSK_DEV=1)
husk dev

# Production build (runs beforeBuildCommand, verifies frontendDist, runs pace build)
husk build
```

You can also scaffold a minimal vanilla app in one command:

```bash
husk init my-app
cd my-app
husk dev
```

## Examples & Benchmarks

Husk ships with two real-world desktop apps under [`./example/`](./example/) — not toy hello-worlds:

- **[UniPace](./example/unipace)** — Desktop office suite (Docs, Sheets with formulas, Slides) built with **SolidJS + Tailwind CSS**.
- **[Paceman](./example/paceman)** — API client & HTTP/HTTPS traffic inspector built with **TanStack Start + Tailwind + shadcn/ui + SQLite3 (FTS5) + native proxy**.

### Measured Size & Build Time

| Metric | UniPace | Paceman |
| --- | ---: | ---: |
| **Native binary** (`pace build`, release, stripped) | **728 KB** (745,264 B) | **1.95 MB** (2,042,848 B) |
| **Frontend assets** (`web/dist/client`) | **1.86 MB** (1,954,107 B) | **873 KB** (893,867 B) |
| **`.deb` package** (`build/bundle/`) | **791 KB** | **1.04 MB** |
| **Portable archive / AppImage** | **918 KB** (`.tar.gz`) | **2.01 MB** (`.AppImage`) |
| **Frontend build** (`bun run --cwd web build`) | **0.95s** | **2.58s** |
| **Native build** (`pace build`) | **1.29s** | **3.65s** |
| **Total build time** | **2.24s** | **6.23s** |

> For comparison, a blank Electron app typically ships **150–250 MB** before you add your own UI or backend. Because Husk uses the OS native WebView and compiles Pace directly to a stripped native executable, even a full office suite (`UniPace`) or a SQLite-backed API client + proxy (`Paceman`) packages into **~0.8–2.0 MB** and compiles in seconds.

**Environment:** `pace 0.5.0`, Linux 7.0.0 x86_64, AMD Ryzen 7 7730U (16 threads).

Reproduce locally:

```bash
cd example/unipace   # or example/paceman
bun run --cwd web build && pace build
ls -lh build/unipace # or build/paceman
```

## API Overview

- `HuskConfig` & `HuskManifest`: fluent window configuration (`withTitle`, `withSize`, `withMinSize`, `withMaxSize`, `withResizable`, `withDecorated`, `withMaximized`, `withFullscreen`, `withCentered`, `withDevTools`, `withUserAgent`, `withInitScript`, `withBackgroundColor`, `withAllowedIpcOrigins`) and `[tool.husk]` TOML manifest loading (`HuskManifest.load`, `Husk.openApp`).
- `Husk.create(config)` & Window Controls: `setTitle`, `setSize`, `setMinSize`, `setMaxSize`, `setPosition`, `setResizable`, `setDecorated`, `setAlwaysOnTop`, `setSkipTaskbar`, `setOpacity`, `setBackgroundColor`, `maximize`, `unmaximize`, `minimize`, `setFullscreen`, `center`, `show`, `hide`, `focus`, `startDrag`.
- Navigation & Scripts: `navigate(url)`, `setHtml(html)`, `setHtmlWithBase(html, baseUrl)`, `reload()`, `goBack()`, `goForward()`, `stopLoading()`, `canGoBack()`, `canGoForward()`, `getTitle()`, `getUrl()`, `setZoom()`, `getZoom()`, `addInitScript(js)`.
- Two-way IPC & Events: `bind`, `bindString`, `bindUnit`, `bindJson`, `bindResult`, `bindAsync`, `bindJsonAsync` (with thread-safe `HuskReply`), `unbind`, `emit(event, payloadJson)`, `emitJson(event, payload)` (`window.husk.on(event, fn)`), `onClose`, `onBeforeClose`, `onTitleChanged`, `onNewWindow`, `onResize`, `onMove`, `onFocus`, `onBlur`, `eval(js)`, `evalAsync(js, callback)`, `dispatch(task)`.
- Native Dialogs, Clipboard & System Tray: `openFileDialog`, `openFilesDialog`, `openFolderDialog`, `saveFileDialog`, `alertDialog`, `confirmDialog`, `getClipboard`, `setClipboard`, `setTray`, `removeTray`.
- Custom URI Schemes: `registerScheme(scheme, handler)`, `registerSchemeRequest(scheme, handler)` (`HuskSchemeRequest`), `serveDirectory(scheme, rootDir)`, and `serveSpaDirectory(scheme, rootDir, spaEntry = "index.html")` with `HuskAsset` (`fromBytes`, `json`, `withStatus`, `withHeader`, `withCacheControl`, `withETag`), `mimeTypeForPath`, and path-traversal / NUL-byte protection.
- Lifecycle: `run()`, `terminate()`, `isClosed()`.

## License

MIT — see [LICENSE](./LICENSE).
