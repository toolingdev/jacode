#!/usr/bin/env bun
import { $ } from "bun"
import { homedir } from "node:os"
import path from "node:path"

// Fork feature: puts the installed app's own worker build on a remote worker, so the worker and the desktop app run
// the exact same version and no feature exists on one and not the other. Run it after `fork-install.ts`, which builds
// the Linux worker binaries with the app's version.
//
//   JACODE_WORKER_HOST=user@host bun script/fork-worker.ts
//
// The worker is a Linux machine reached over ssh, running the server as the systemd unit `opencode-worker` from
// /opt/opencode/bin. The binary it replaces is kept beside it as `opencode.prev`, which is the way back. Restarting
// the unit stops whatever the worker is in the middle of.
const host = process.env.JACODE_WORKER_HOST

if (!host) throw new Error("Set JACODE_WORKER_HOST to the worker's ssh address, e.g. user@host")

const app = process.env.JACODE_APP ?? "/Applications/JaCode.app"
const version = (await $`defaults read ${path.join(app, "Contents/Info.plist")} CFBundleShortVersionString`.text()).trim()
const machine = (await $`ssh ${host} uname -m`.text()).trim()
const arch = machine === "aarch64" || machine === "arm64" ? "arm64" : "x64"
const binary = path.join(
  homedir(),
  "Library/Application Support/OpenCodeFork/desktop/worker",
  version,
  `opencode-linux-${arch}`,
)

if (!(await Bun.file(binary).exists()))
  throw new Error(`No worker build for app version ${version} at ${binary}. Run script/fork-install.ts first.`)

await $`scp -q ${binary} ${`${host}:/tmp/opencode.new`}`

const reported = await $`ssh ${host} ${[
  "set -e",
  "sudo cp /opt/opencode/bin/opencode /opt/opencode/opencode.prev",
  "sudo install -m 755 /tmp/opencode.new /opt/opencode/bin/opencode",
  "rm -f /tmp/opencode.new",
  "sudo systemctl restart opencode-worker",
  "sleep 4",
  "systemctl is-active opencode-worker >/dev/null",
  "/opt/opencode/bin/opencode --version",
].join(" && ")}`.text()

if (!reported.includes(version))
  throw new Error(`Worker reports ${reported.trim()}, expected ${version}. The previous build is at opencode.prev.`)

console.log(`Worker ${host} now runs ${version}, the same build as ${app}`)
