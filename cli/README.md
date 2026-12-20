# `pace-husk` CLI

External subcommand runner for Pace (`pace husk <command>`) that scaffolds Husk projects, checks system dependencies, and orchestrates `[tool.husk.build]` dev/build workflows from `pace.toml`.

## Installation (Local)

Build and install the CLI binary into `~/.pace/bin/pace-husk`:

```bash
cd packages/husk/cli
pace build
mkdir -p ~/.pace/bin
cp build/pace_husk ~/.pace/bin/pace-husk
chmod +x ~/.pace/bin/pace-husk
```

## Usage

```bash
# Scaffold a new vanilla Husk app
pace husk init my-app

# Check Pace toolchain and Linux WebView system libraries
pace husk info

# Start beforeDevCommand, wait for devUrl, run `HUSK_DEV=1 pace run`, and clean up on exit
pace husk dev

# Run beforeBuildCommand, verify frontendDist/spaEntry, and run `pace build`
pace husk build
```
