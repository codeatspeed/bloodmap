#!/usr/bin/env node
"use strict";
// Finds the binary npm installed for this platform and hands over to it.
const { spawnSync } = require("node:child_process");
const { chmodSync } = require("node:fs");

const SUPPORTED = ["linux-x64", "linux-arm64", "darwin-arm64", "darwin-x64"];
const platform = `${process.platform}-${process.arch}`;

function fail(message) {
  console.error(`bloodmap: ${message}`);
  process.exit(2);
}

function findBinary() {
  if (process.env.BLOODMAP_BINARY) return process.env.BLOODMAP_BINARY;
  if (!SUPPORTED.includes(platform)) {
    const hint = process.platform === "win32" ? " Windows is not supported yet. The Linux build may work in WSL, but that is untested." : "";
    fail(`no binary for ${platform}. Supported: ${SUPPORTED.join(", ")}.${hint}`);
  }
  try {
    return require.resolve(`@bloodmap/${platform}/bin/bloodmap`);
  } catch {
    fail(
      `the package @bloodmap/${platform} is not installed.\n` +
        "npm skips it when optional dependencies are off, or when node_modules came from another platform.\n" +
        "Reinstall with: npm install bloodmap --include=optional",
    );
  }
}

const binary = findBinary();
const run = () => spawnSync(binary, process.argv.slice(2), { stdio: "inherit" });
let result = run();
if (result.error && result.error.code === "EACCES") {
  // Some package managers drop the executable bit.
  try {
    chmodSync(binary, 0o755);
    result = run();
  } catch {}
}
if (result.error) fail(`cannot run ${binary}: ${result.error.message}`);
if (result.signal) process.kill(process.pid, result.signal);
process.exit(result.status ?? 2);
