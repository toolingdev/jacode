import { compose } from "@opencode/plugin/gui/host"
import context from "./context"
import btw from "./btw"
import debug from "./debug"
import terminal from "./terminal"
import file from "./file"
import review from "./review"
import details from "./details"
import browser from "./browser"
import pairing from "./pairing"
import updater from "./updater"
import ssh from "./ssh"
import wsl from "./wsl"
import microsoftOffice from "./microsoft-office"
import sources from "./sources"
import goal from "./goal"
import customProviders from "./custom-providers"
import imageGen from "./image-gen"
import mcpServers from "./mcp-servers"
import routing from "./routing"
import visual from "./visual"
import weather from "./weather"
import time from "./time"
import workers from "./workers"
import subscriptionUsage from "./subscription-usage"
import computer from "./computer"
import mcpApp from "./mcp-app"

/** Built-in plugins with their main entries, by id. Lists every built-in so their ids stay reserved. */
export const builtins = compose({
  context,
  btw,
  debug: { ...debug, mainEntry: () => import("./debug/main") },
  terminal,
  file,
  review,
  details,
  browser: { ...browser, mainEntry: () => import("./browser/main") },
  pairing: { ...pairing, mainEntry: () => import("./pairing/main") },
  updater: { ...updater, mainEntry: () => import("./updater/main") },
  ssh: { ...ssh, mainEntry: () => import("./ssh/main") },
  wsl: { ...wsl, mainEntry: () => import("./wsl/main") },
  "microsoft-office": microsoftOffice,
  sources,
  goal,
  "custom-providers": customProviders,
  "image-gen": imageGen,
  "mcp-servers": mcpServers,
  routing,
  visual,
  weather,
  time,
  workers: { ...workers, mainEntry: () => import("./workers/main") },
  "subscription-usage": subscriptionUsage,
  computer,
  "mcp-app": mcpApp,
})
