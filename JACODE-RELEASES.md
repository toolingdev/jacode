# JaCode releases

Each release lists what JaCode added and what it brought in from upstream OpenCode. Builds are on the
[Releases page](https://github.com/toolingdev/jacode/releases).

## 2026.12.14

The Mac app is still not signed, so macOS warns the first time it opens: right-click JaCode in Applications and choose
Open, or run `xattr -dr com.apple.quarantine /Applications/JaCode.app` in Terminal. An installed JaCode offers this
build as an update.

### Downloads

- `JaCode-2026.12.14-mac-arm64.zip`: the desktop app for Apple silicon Macs. Unzip and move JaCode to Applications.
- `opencode-linux-x64` and `opencode-linux-arm64`: the worker software for Linux computers, the same version as the
  app (`0.0.0-dev-202612141447`). The app installs and updates them on your workers itself.
- `jacode-release-0.0.0-dev-202612141447.json`: the manifest the app and workers use to find and check this release.

### What JaCode adds

- **Several images at once.** When an image request returns more than one picture, all of them are saved and the reply
  is asked to show each one inline.
- **Cards.** Scrolling to a visual card no longer throws the chat to the top.

### Brought in from upstream OpenCode

342 upstream commits, through `e63e5a4b3f` (2026-12-13). Highlights:

- **App**: group chats by date in the New navigation, Claude Agent listed under Anthropic when connecting, the sidebar
  spinner only on the helper that is busy, and the customized sidebar keeps its place when a tab closes.
- **Providers**: LiteLLM with company sign-in and Kong AI Gateway ship for everyone, speech and transcription models
  can be used through the server, voice works with custom realtime providers, and a long list of fixes for Bedrock,
  Gemini, Cohere, Mistral, Venice and OpenAI.
- **Helpers**: a helper can start helpers of its own, two levels deep.
- **Automations**: change one in place, set its timeout or leave it without one, and hear about it in the chat when one
  pauses itself.
- **Code Mode**: clearer errors that show the expected input and the calls that already ran, and shell commands that
  stop at their timeout.
- **Core**: an MCP server that restarts is reconnected, paid image and transcription jobs are never started twice by a
  retry, and notices interrupted by a shutdown arrive at the next start.
- Many fixes across the TUI, the background service and saved Code Mode state.

### Kept as JaCode has it

Where upstream changed code JaCode had changed, JaCode's version stays: the actions on configured providers in
Settings › Providers, generated images shown inline in the reply, and the guidance that tells a chat to split work
across helpers and workers.

### Left out

- **Upstream's new desktop app.** On 2026-12-13 upstream removed the app JaCode is built on and replaced it with a
  different one, called Rune. JaCode keeps its own app, so that change and the upstream commits after it are not in
  this release.

## 2026.12.10

The Mac app is still not signed, so macOS warns the first time it opens: right-click JaCode in Applications and choose
Open, or run `xattr -dr com.apple.quarantine /Applications/JaCode.app` in Terminal. An installed JaCode offers this
build as an update.

### Downloads

- `JaCode-2026.12.10-mac-arm64.zip`: the desktop app for Apple silicon Macs. Unzip and move JaCode to Applications.
- `opencode-linux-x64` and `opencode-linux-arm64`: the worker software for Linux computers, the same version as the
  app (`0.0.0-dev-202612101508`). The app installs and updates them on your workers itself.
- `jacode-release-0.0.0-dev-202612101508.json`: the manifest the app and workers use to find and check this release.

### What JaCode adds

- **Phones.** On iPhone, Safari can throw the chat to the top while you scroll back through it; the chat now puts you
  back where you were instead of leaving you stuck at the top.
- **Updates in the browser.** A web window that opens with a newer build already downloaded switches to it right away.

### Brought in from upstream OpenCode

295 upstream commits, through `3e3c22bd3a` (2026-12-10). Highlights:

- **App**: select several sessions in the sidebar and act on them together, a links setting for where links open
  (Shift-click opens the other way), an experimental model menu with speeds and offers, an experimental Settings ›
  Roles page for subagent and title models, MCP Apps in the side panel, Home search across every session, closing a
  project closes its tabs, and the composer's model follows changes made elsewhere.
- **Providers**: LiteLLM (with company sign-in and model discovery), Portkey and Kong AI Gateway, DeepInfra images,
  Copilot Auto tiers, and fixes for Bedrock regions and Copilot.
- **Core**: pasted attachments are stored and the agent gets a path to them, MCP server skills load by default, remote
  MCP servers are pooled, automations can pick the subagent's model and a stuck one only blocks itself, sessions
  recover from too-many-media and payload-too-large errors, and the User-Agent goes with every AI request.
- **Code Mode**: a REPL with its own globals per session, faster and sturdier runs, and MCP Apps from tools it calls.
- Many fixes across the timeline, the TUI, media and providers.

### Kept as JaCode has it

Where upstream changed code JaCode had changed, JaCode's version stays: the Auto section and the plan filter in
Settings › Models (upstream's title-model control sits beside them), Smart Auto in sent messages, the remote access
status in the server (under upstream's new policy that can turn remote access off), inline generated images (now with
the provider's warnings), message times, and JaCode's own plugins beside upstream's MCP App plugin.

### Left out

- Upstream's "Check for updates automatically" and "Install updates on quit" switches: JaCode updates from its own
  releases and always checks.

## 2026.12.07

The Mac app is still not signed, so macOS warns the first time it opens: right-click JaCode in Applications and choose
Open, or run `xattr -dr com.apple.quarantine /Applications/JaCode.app` in Terminal. An installed JaCode offers this
build as an update.

### Downloads

- `JaCode-2026.12.07-mac-arm64.zip`: the desktop app for Apple silicon Macs. Unzip and move JaCode to Applications.
- `opencode-linux-x64` and `opencode-linux-arm64`: the worker software for Linux computers, the same version as the
  app (`0.0.0-dev-202612071913`). The app installs and updates them on your workers itself.
- `jacode-release-0.0.0-dev-202612071913.json`: the manifest the app and workers use to find and check this release.

### What JaCode adds

- **Usage page.** Settings › Usage has one card per provider across every connected computer: the plan's allowance
  once (OpenCode Go's 5-hour, weekly and monthly use included), what each computer used it for, and the models behind
  a Show toggle. The plan menu in the chat header opens it, and hovering the chat's spend shows it by provider.
- **Backup models.** When a provider's allowance runs out, the chat moves to the next backup model, and a failing
  backup hands on to the one after it.
- **Message times.** Every message shows when it was sent, and every reply when it finished, without hovering.
  Hover a time for the full date.
- **Phones.** The pills above the composer move into the touch bar's add menu, and the jump-to-latest button no
  longer hides under them.
- **Pairing.** Pair a device straight to a worker, from the worker's chat header.

### Brought in from upstream OpenCode

536 upstream commits, through `d5f621afc4` (2026-12-06). Highlights:

- **Artifacts**: a new artifact store with S3, Cloudflare and Vercel providers.
- **Code Mode**: a stateful REPL with concurrent cells, scripts that survive a server restart and resume after a
  handoff, a classify tool for decision models, and durable shell and execute calls.
- **Media**: read audio and video files with models that accept them, @mention attached media, step through a
  reply's images with the arrow keys, and image, video and transcription jobs share one shape.
- **Models**: new chats start on the most recently used model, a title model can be set in Settings › Models, and
  models.dev data ships with the app.
- **Machines and workers**: read files and run shell commands on paired machines, local paths in machine copy and
  move, and the pairing address can be edited in the Pair a device dialog.
- **App**: Settings opens in its own window with Mod+Shift+Comma, a contextual add menu and side panel empty state,
  automations can run now from the list, and the new question UI is on in every build.
- **Tools**: a cancel tool for background work, ripgrep on the shell PATH, and MCP resilience always on.
- Many fixes across the timeline, the TUI, providers and sign-in.

### Kept as JaCode has it

Where upstream changed code JaCode had changed, JaCode's version stays: Auto rows in the model pickers and the Auto
section in Settings › Models, the plan badges and provider switches in Settings, worker pairing with its link QR code
and address list, "This computer" in the Workers list, inline generated images, message times, and "chat" wording in
new texts.

### Left out

- Upstream's "Check for updates automatically" and "Install updates on quit" switches: JaCode updates from its own
  releases and always checks.
- Upstream's speed selector was removed upstream, so the composer no longer needs JaCode's Auto special case for it.

## 2026.11.30

The Mac app is still not signed, so macOS warns the first time it opens: right-click JaCode in Applications and choose
Open, or run `xattr -dr com.apple.quarantine /Applications/JaCode.app` in Terminal. An installed JaCode offers this
build as an update.

### Downloads

- `JaCode-2026.11.30-mac-arm64.zip`: the desktop app for Apple silicon Macs. Unzip and move JaCode to Applications.
- `opencode-linux-x64` and `opencode-linux-arm64`: the worker software for Linux computers, the same version as the
  app (`0.0.0-dev-202611301521`). The app installs and updates them on your workers itself.
- `jacode-release-0.0.0-dev-202611301521.json`: the manifest the app and workers use to find and check this release.

### Brought in from upstream OpenCode

131 upstream commits, through `6bfb66a536` (2026-11-30). Highlights:

- **Model picker**: free models group last, OpenCode accounts switch from the picker, Go usage shows there, and the
  model chip shows a usage badge. Connecting OpenCode asks you to sign in first.
- **Automations** ship for everyone: no Experimental switch any more, and a tidier list.
- **Machines and workers**: native Windows workers, each machine's status in one place with the reason a refused one
  is offline, only usable machines offered to the model, and cleaner links when a machine is removed.
- **Tools**: read returns whole lines, grep output is capped and shows the part of a long line around a match, long
  shell output keeps its start and end, and whole-file writes no longer race edits.
- **Code Mode**: no fixed limits on `agent()` and `llm()` runs, clearer errors naming the failing call, and its calls
  show flat in the New timeline.
- **Memory**: one global memory workspace shared across projects, renamed to files.
- **Agents**: markdown agent files can set `name` in their frontmatter, and an idle subagent's Claude process stops.
- **Web search** fails over to another provider on quota and provider errors.
- Many fixes across MCP connections and sign-in, Gemini and DeepSeek timeouts, sandbox confinement, the TUI and the
  settings catalog.

### Kept as JaCode has it

Where upstream changed code JaCode had changed, JaCode's version stays: Auto rows in the redesigned model picker,
Auto's scope on the model chip beside the new usage badge, project colors and the worker marker on tab avatars, the
computer and worker icons on Home, and "chat" wording in new texts.

### Left out

Nothing. The Automations row under Settings › Experimental is gone because upstream turned automations on for everyone.

## 2026.11.27

The Mac app is still not signed, so macOS warns the first time it opens: right-click JaCode in Applications and choose
Open, or run `xattr -dr com.apple.quarantine /Applications/JaCode.app` in Terminal. An installed JaCode offers this
build as an update.

### Downloads

- `JaCode-2026.11.27-mac-arm64.zip`: the desktop app for Apple silicon Macs. Unzip and move JaCode to Applications.
- `opencode-linux-x64` and `opencode-linux-arm64`: the worker software for Linux computers, the same version as the
  app (`0.0.0-dev-202611272116`). The app installs and updates them on your workers itself.
- `jacode-release-0.0.0-dev-202611272116.json`: the manifest the app and workers use to find and check this release.

### What JaCode adds

- **Auto handles screenshots.** When a tool hands back an image and the model Auto picked can't read images, the
  chat moves to a model that can.
- **Auto takes refused prompts elsewhere.** When the model Auto picked refuses a prompt, Auto hands it to a less
  restricted model.
- The composer's model chip says Auto in an Auto chat, and Settings › Mac control has the standard page heading.

### Brought in from upstream OpenCode

312 upstream commits, through `68ea328db1` (2026-11-27). Highlights:

- **Questions**: answer a question from the composer (the New question UI experiment), and submit answers with Enter,
  with a setting for Cmd/Ctrl+Enter.
- **Chats**: bare `/rename` makes a new title, a Copy submenu in chat menus, archived chats show dimmed in Search,
  interrupting before the model answers undoes the prompt, and a chat you send input to is unarchived.
- **Models**: model speeds (fast, flex) ship for everyone, a searchable model list after connecting a provider, and
  voice, embedding and transcription models can be set in config.
- **Browser pane**: an address bar and recent pages on the side panel's New tab.
- **Code Mode**: scripts can call `agent()` and `llm()` and ask for structured JSON output; a script's file changes
  group into one patch, and its file calls show as reads and writes.
- **Automations**: Home shows where each automation runs and which chat it wakes; failed runs no longer pause them.
- **Machines**: copy files and forward ports directly between machines.
- **Themes**: Sakura, Espresso, Witch Hazel, E-Ink, Dune, Modus, Alabaster, VS Code, Cyberdream, Poimandres and
  Oxocarbon, with contrast tuned to WCAG 2.2. OpenMono is the default mono font.
- **Lab**: the Component Lab is now Lab, with pages and states.
- Many fixes across providers (Z.AI, Tencent, Copilot, ChatGPT accounts, Claude Code), MCP OAuth and connections,
  ACP, the TUI, and the terminal.

### Left out

- **Install updates on quit** (upstream setting): it relies on upstream's updater, and JaCode updates itself from
  its own releases.

## 2026.11.23

The Mac app is still not signed, so macOS warns the first time it opens: right-click JaCode in Applications and choose
Open, or run `xattr -dr com.apple.quarantine /Applications/JaCode.app` in Terminal. An installed JaCode offers this
build as an update.

### Downloads

- `JaCode-2026.11.23-mac-arm64.zip`: the desktop app for Apple silicon Macs. Unzip and move JaCode to Applications.
- `opencode-linux-x64` and `opencode-linux-arm64`: the worker software for Linux computers, the same version as the
  app (`0.0.0-dev-202611231451`). The app installs and updates them on your workers itself.
- `jacode-release-0.0.0-dev-202611231451.json`: the manifest the app and workers use to find and check this release.

### What JaCode adds

- **Updates from JaCode's releases.** The app checks this repository's releases, downloads a newer build in the
  background and installs it with one click; workers move to the app's exact version.
- **Mac control.** A chat can see and work this Mac's screen; it asks in the chat first, and Settings has the page
  that controls it.
- **Helpers.** A chat can spread its work across helpers, each on its own model (Auto picks one per helper) or on a
  worker.
- **Tools per chat.** Switch connected tools on or off for one chat from the Tools pill.
- **Auto retries.** When the model Auto picked fails, the prompt moves at once to the next model that fits.
- **Long chats stay light.** A chat is summarized once it reaches about 200K tokens, even on models that hold more.
- Cards now show in the browser and on paired phones.

### Brought in from upstream OpenCode

212 upstream commits, through `698800f59c` (2026-11-23). Highlights:

- **Automations** are now a plain `automations` config key, on unless you set it to `false`. They can run a fixed shell
  command, scheduled code gets the chat's Code Mode tools, plugins can create and manage them, and the automation
  tools have their own `automation` group.
- **Model speeds**: a model's faster and slower service tiers (fast, flex) show as a speed of that model instead of
  separate entries.
- **Chats**: archive the open chat with ⌘⇧S, open a chat in the background from Home, drafts in the inbox sidebar,
  and send browser, file and review comments with Mod+Enter.
- **Timeline**: tall file diffs fold, a Code Mode script's diffs show while it runs, and long script groups no
  longer freeze the timeline.
- **Browser pane**: import browsing history and complete the address bar from it, open links beside the tab they came
  from, middle-click opens a new tab, and each site's icon shows in its tab.
- **Model picker** stays responsive with large catalogs and no longer jumps on open, scroll or select.
- **Other**: Claude Agent as a web search provider, key chords in shortcuts, back and forward mouse buttons, newer MCP
  protocol with push events, ChatGPT plan model lists from models.dev, and many focus-ring, compaction, shell and
  Windows fixes.

### Kept as JaCode has it

Where upstream changed code JaCode had changed, JaCode's version stays: Auto in the model picker (now beside model
speeds), the plan filter and prices in Settings › Models, "chat" wording in new texts, the JaCode name, and the
automation tools pinned so the model always knows it can schedule work.

### Replaced by upstream's version

- JaCode's own switch that kept automations on in every build. Upstream now keeps automations on by default in every
  build through the `automations` config key, so nothing changes for you; an old `experimental.automations` setting
  is still read.

### Left out

Nothing. Every upstream change came in.

## 2026.11.20

The first published JaCode build. The Mac app is not signed yet, so macOS warns the first time it opens: right-click
JaCode in Applications and choose Open, or run `xattr -dr com.apple.quarantine /Applications/JaCode.app` in Terminal.

### Downloads

- `JaCode-2026.11.20-mac-arm64.zip`: the desktop app for Apple silicon Macs. Unzip and move JaCode to Applications.
- `opencode-linux-x64` and `opencode-linux-arm64`: the worker software for Linux computers, the same version as the
  app. The app does not download these yet; copy the one for your worker's processor into
  `~/Library/Application Support/OpenCodeFork/desktop/worker/0.0.0-dev-202611201646/` on the Mac before adding a
  worker, or set the worker up from this repository with `script/fork-worker-setup.ts`.

### What JaCode adds

See [JACODE.md](JACODE.md) for the full guide. In short:

- **A new look.** The JaCode icon, a startup animation in which the mark assembles out of chaos (one of five scenes
  at random), and a new switch: a grey circle when off, a teal figure steered by a Lorenz system when on.
- **Chats without a folder**, tabs colored by project, unread dots that say whether news came from a worker, and an
  optional thinking companion.
- **Auto**: the app picks a model for each prompt from the providers you allow, in two stages.
- **Workers**: other computers that stay on. Start a chat on a worker, or hand a scheduled task to one; results come
  back to the chat that asked when this computer is on.
- **Providers**: connect from a catalog, add any OpenAI-compatible provider, see and edit config-file providers, and
  switch a provider off without removing it.
- **Add-ons** included with the app, such as Bible passages and weather units, all opt-in.
- **Cards and charts** for weather, usage, quotes and outlines, and the exact time from network time servers.
- **Ways in**: choose how a phone or another computer reaches this one (Tailscale, Tailscale Funnel, OpenTunnel, the
  same network, or an address of your own), put them in order, and see which work. Pairing picks the way the QR code
  uses, and a phone needs only its camera and browser.

### Brought in from upstream OpenCode

290 upstream commits, through `6e924965c6` (2026-11-19). Highlights:

- **Automations** replace schedules: run a prompt or a Code Mode program at a time, on an interval, on a cron, or when
  a connected MCP server sends an event. JaCode keeps them on in every build, and worker tasks use them too.
- **Browser pane**: signed-in browsing with extensions, previews, permission prompts, camera and microphone for sites
  you allow, and mobile and custom viewport sizes.
- **Tabs and sidebar**: experimental tab groups, group and sort options for recent chats, pin and mute, and a setting
  to keep the side panel across chats.
- **Code Mode**: scripts that run long move to the background and show as running work; more file and path APIs.
- **Plugins** can be checked for updates and updated in Settings › Extensions; `name@latest` plugins update
  themselves.
- **Timeline**: math renders as display math, long code lines wrap, conversation search has previous and next
  buttons, and the copy button always shows.
- **Models**: GPT 6.2 Sol and Astra in the ChatGPT list, Claude Agent usage control, and an experimental video tool.
- New icon artwork, unified focus rings, and many fixes.

### Kept as JaCode has it

Where upstream changed something JaCode had already changed, JaCode's version stays: the switch design, "chat"
wording, the JaCode name, pairing under Workers, and no self-updating from upstream's feeds.
