# `pace-husk` CLI

Standalone runner that reads `[tool.husk.build]` from `pace.toml` and orchestrates frontend + Pace builds in a single command.

## Usage

From any Husk project directory (e.g. `packages/husk/example`):

```bash
# Start beforeDevCommand, wait for devUrl, run `HUSK_DEV=1 pace run`, and clean up on exit
pace run --manifest-path ../cli/pace.toml -- dev

# Or build the binary once and place it on PATH:
cd ../cli && pace build
./build/pace_husk dev
./build/pace_husk build
```

When Pace adds external `pace-<cmd>` subcommand discovery, renaming/symlinking the binary to `pace-husk` on `PATH` will also enable:

```bash
pace husk dev
pace husk build
```
