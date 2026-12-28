# `husk` CLI

Standalone CLI runner for Husk desktop apps (`husk <command>`) that scaffolds projects, checks system dependencies, and orchestrates `[tool.husk.build]` dev/build/bundle workflows from `pace.toml`.

## Installation (Local)

Build and install the CLI binary into `~/.pace/bin/husk`:

```bash
pace install --path packages/husk/cli
```

Or from inside `packages/husk/cli`:

```bash
cd packages/husk/cli
pace install -g
```

## Usage

```bash
# Scaffold a new vanilla Husk app
husk init my-app

# Check Pace toolchain and Linux WebView system libraries
husk info

# Start beforeDevCommand, wait for devUrl, run `HUSK_DEV=1 pace run`, and clean up on exit
husk dev

# Run beforeBuildCommand, verify frontendDist/spaEntry, and run `pace build`
husk build

# Build (--release by default) and bundle for tar, deb, appimage, or all
husk bundle --target appimage
```
