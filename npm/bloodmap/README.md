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

`--json` works on every command. Linux (x64, arm64) and macOS 15 or later (Apple silicon, Intel);
the macOS binaries have not been run on a Mac yet. On Windows, use WSL.

The index is kept in `.bloodmap/`, which ignores itself in git. `npx` and Node add start-up time to
each call; for full speed, run the native binary from `node_modules/@bloodmap/<platform>/bin/`.
