import { lazy, onCleanup, Show, Suspense } from "solid-js"
import { Command, SettingsPage, Slot, type Plugin, type ServerRef } from "@opencode/plugin/gui"
import { onIdle } from "@opencode/plugin/gui/builtin"
import { Pairing } from "./contract"
import type definition from "./index"

const setup: Plugin.Setup<typeof definition> = (ctx) => {
  if (!ctx.desktop) return
  const layout = ctx.layout
  const servers = ctx.servers
  const pairing = ctx.use(Pairing)
  const sessions = ctx.sessions
  const dialogs = ctx.dialogs
  const Page = lazy(() => import("./page"))
  const stored = ctx.stores.address

  const address = {
    get value() {
      return stored.value.url ?? undefined
    },
    set: (url: string | undefined) => stored.set({ url: url ?? null }),
  }

  // Settings rows are small; load them while idle so settings opens without a blank row.
  onCleanup(onIdle(() => void Page.preload()))

  // The desktop's own server. Its ref is already authenticated in this window, so codes need no main process.
  const local = () =>
    servers
      .list()
      .map((id) => servers.get(id))
      .find((server) => server?.builtin)

  // Fork feature: every other server the app lists is a worker a device can pair with directly.
  const workers = () =>
    servers
      .list()
      .map((id) => servers.get(id))
      .filter((server): server is ServerRef => !!server && !server.builtin)

  ctx.add(SettingsPage, {
    id: "pairing",
    // Fork feature: pairing a device lives on the Workers page.
    page: "servers",
    icon: ctx.icons.pair,
    get title() {
      return ctx.t("title")
    },
    get entries() {
      const pairingEntry = { id: "pairing", title: ctx.t("title"), keywords: "pair device qr phone remote" }

      // Remote access and the display setting exist only while pairing's main side answers.
      if (pairing().status !== "active") return [pairingEntry]

      return [
        pairingEntry,
        {
          id: "settings-remote-access",
          title: ctx.t("remote.title"),
          description: ctx.t("remote.description"),
          keywords: "internet tunnel opentunnel",
        },
        {
          id: "settings-keep-screen-active",
          title: ctx.t("screenActive.title"),
          description: ctx.t("screenActive.description"),
          keywords: "display sleep awake local",
        },
      ]
    },
    render: () => (
      <Suspense>
        <Page server={local} pairing={pairing} address={address} workers={workers} />
      </Suspense>
    ),
  })

  ctx.add(Command, () => ({
    id: "open",
    title: ctx.t("command.title"),
    group: ctx.t("command.category.server"),
    run: () => layout.settings("pairing"),
  }))

  // Fork feature: pair a device with the worker a chat runs on, from a QR button in that chat's header or the palette.
  const pairWorker = async (server: ServerRef) => {
    const { WorkerPairingDialog } = await import("./worker")

    dialogs.open(() => <WorkerPairingDialog server={server} />)
  }

  const worker = (server: ServerRef | undefined) => (server && !server.builtin && server.connected ? server : undefined)

  ctx.add(Slot, {
    at: "session.header",
    order: 6,
    render: (input) => (
      <Show when={worker(input.session.server)}>
        {(server) => (
          <ctx.ui.Tooltip value={ctx.t("worker.command")} placement="bottom">
            <ctx.ui.IconButton
              icon={ctx.icons.pair}
              label={ctx.t("worker.command")}
              variant="ghost"
              size="small"
              onClick={() => void pairWorker(server())}
            />
          </ctx.ui.Tooltip>
        )}
      </Show>
    ),
  })

  ctx.add(Command, () => {
    const server = worker(sessions.current()?.server)

    return {
      id: "open-worker",
      title: ctx.t("worker.command"),
      group: ctx.t("command.category.server"),
      keywords: "pair device qr phone worker remote",
      enabled: !!server,
      run: () => {
        if (server) void pairWorker(server)
      },
    }
  })
}

export default setup
