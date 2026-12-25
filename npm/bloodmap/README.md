# bloodmap

*⚠️ Built in pre-alpha Blood. Fast, experimental, and actively evolving.*

A structural index of your codebase for AI coding agents: a ranked map, symbol search, exact source
and references. No daemon, no server, no API keys.

```sh
npx bloodmap map --budget 4000       # the most depended-upon signatures
npx bloodmap sym <query>             # fuzzy symbol search
npx bloodmap read <file:symbol>      # one symbol's source and its imports
npx bloodmap refs <symbol>           # everything that uses it
npx bloodmap diff-ctx                # what changed since HEAD, and who depends on it
npx bloodmap init --agent            # teach your agents these commands
```

`--json` works on every command.

## Platforms

| Platform | Status | Notes |
|---|---|---|
| Linux, x64 and arm64 | **Supported** | One static binary for each, for any distribution |
| macOS 15 or later, Apple silicon | **Supported** | |
| macOS 15 or later, Intel | **Supported** | Tested only on GitHub's Intel Macs |
| macOS 14 or older | **Not supported** | |
| Windows, through WSL 2 | **Supported** | Install and run it inside WSL 2, and keep the repository on its Linux disk, not under `/mnt/c` |
| Windows without WSL, or WSL 1 | **Not supported** | There is no native Windows version yet |

The index is kept in `.bloodmap/`, which ignores itself in git. `npx` and Node add start-up time to
each call; for full speed, run the native binary from `node_modules/@bloodmap/<platform>/bin/`.
