# `pace-husk` CLI

External subcommand runner for Pace (`pace husk <command>`) that scaffolds Husk projects, checks system dependencies, and orchestrates `[tool.husk.build]` dev/build workflows from `pace.toml`.

## Installation (Local)

Build and install the CLI binary into `~/.pace/bin/pace-husk`:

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
pace husk init my-app

# Check Pace toolchain and Linux WebView system libraries
pace husk info

# Start beforeDevCommand, wait for devUrl, run `HUSK_DEV=1 pace run`, and clean up on exit
pace husk dev

# Run beforeBuildCommand, verify frontendDist/spaEntry, and run `pace build`
pace husk build
```
