import { Button } from "@opencode/ui/button"
import { Dialog, DialogBody, DialogHeader, DialogTitleGroup } from "@opencode/ui/dialog"
import { Loader } from "@opencode/ui/loader"
import { createMemo, createSignal, For, Match, onCleanup, Show, Switch, type Accessor } from "solid-js"
import { renderSVG } from "@opencode/util/qr"
import { usePlugin, type ServerRef } from "@opencode/plugin/gui"
import type definition from "./index"
import { addressMethod, countdown, deviceAddresses } from "./remote"

/**
 * Fork feature: pair a phone or another computer with a worker rather than with this Mac. The code comes from the
 * worker's own server, and the links use the worker's addresses another device can reach, so the device talks to the
 * worker directly.
 */
export default function WorkerPairing(props: { workers: Accessor<readonly ServerRef[]> }) {
  const ctx = usePlugin<typeof definition>()
  const ui = ctx.ui
  const dialogs = ctx.dialogs

  return (
    <Show when={props.workers().length > 0}>
      <ui.SettingsSection title={ctx.t("worker.title")}>
        <For each={props.workers()}>
          {(worker) => (
            <ui.SettingsRow
              title={worker.name}
              description={
                worker.connected ? ctx.t("worker.description", { name: worker.name }) : ctx.t("worker.offline")
              }
            >
              <ui.Button
                disabled={!worker.connected}
                onClick={() => dialogs.open(() => <WorkerPairingDialog server={worker} />)}
              >
                {ctx.t("pair.open")}
              </ui.Button>
            </ui.SettingsRow>
          )}
        </For>
      </ui.SettingsSection>
    </Show>
  )
}

type Pairing = {
  readonly code: string
  readonly expiresIn: number
  readonly loadedAt: number
  readonly links: readonly { readonly address: string; readonly url: string }[]
}

type View =
  | { readonly kind: "loading" }
  | { readonly kind: "failed" }
  | { readonly kind: "unreachable" }
  | { readonly kind: "ready"; readonly pairing: Pairing }

/** The QR code dialog for one worker. A code that expires while the dialog is open is replaced at once. */
export function WorkerPairingDialog(props: { server: ServerRef }) {
  const ctx = usePlugin<typeof definition>()
  const system = ctx.system
  const [view, setView] = createSignal<View>({ kind: "loading" })
  const [now, setNow] = createSignal(Date.now())
  const [picked, setPicked] = createSignal<string>()
  const [copied, setCopied] = createSignal<"idle" | "done" | "failed">("idle")
  const controller = new AbortController()
  const signal = AbortSignal.any([ctx.signal, controller.signal])

  const load = () => {
    setView({ kind: "loading" })
    setCopied("idle")

    void props.server.client.server
      .info({ signal })
      .then(async (info) => {
        const addresses = deviceAddresses([props.server.url, ...info.urls])

        if (addresses.length === 0) return setView({ kind: "unreachable" })

        const pairing = await props.server.client.server.pair({ signal })

        setView({
          kind: "ready",
          pairing: {
            code: pairing.code,
            expiresIn: pairing.expires_in,
            loadedAt: Date.now(),
            links: addresses.flatMap((address) => {
              const url = URL.parse(`/auth/connect/${pairing.code}`, address)?.href

              return url ? [{ address, url }] : []
            }),
          },
        })
      })
      .catch(() => {
        if (!signal.aborted) setView({ kind: "failed" })
      })
  }

  const ready = createMemo(() => {
    const current = view()

    return current.kind === "ready" ? current.pairing : undefined
  })

  const remaining = () => {
    const pairing = ready()

    if (!pairing) return 0

    return Math.max(0, pairing.expiresIn - Math.floor(Math.max(0, now() - pairing.loadedAt) / 1000))
  }

  const tick = () => {
    setNow(Date.now())

    if (ready() && remaining() === 0) load()
  }

  const clock = setInterval(tick, 1000)
  document.addEventListener("visibilitychange", tick)
  onCleanup(() => {
    clearInterval(clock)
    document.removeEventListener("visibilitychange", tick)
    controller.abort()
  })

  load()

  const chosen = createMemo(() => {
    const links = ready()?.links ?? []

    return links.find((link) => link.address === picked()) ?? links[0]
  })

  // Scanners expect dark modules on a light quiet zone, so the code stays black on white in every theme.
  const qr = createMemo(() => {
    const url = chosen()?.url

    return url ? renderSVG(url, { border: 4 }) : undefined
  })

  const copy = () => {
    const url = chosen()?.url

    if (!url) return

    void Promise.try(() => system.copy(url)).then(
      () => setCopied("done"),
      () => setCopied("failed"),
    )
  }

  const frame = "mx-auto aspect-square w-full max-w-[calc(100dvh-360px)] shrink-0 rounded-[6px]"

  return (
    <Dialog fit>
      <DialogHeader>
        <DialogTitleGroup
          title={ctx.t("worker.dialog.title", { name: props.server.name })}
          description={ctx.t("worker.dialog.description")}
        />
      </DialogHeader>
      <DialogBody class="flex flex-col gap-4 px-4 pb-4">
        <Switch>
          <Match when={ready()}>
            {(pairing) => (
              <>
                <div
                  class={`${frame} bg-v2-background-bg-base p-6 [&>svg]:size-full`}
                  role="img"
                  aria-label={ctx.t("qr")}
                  innerHTML={qr()}
                />
                <div class="flex flex-wrap items-center gap-2">
                  <span
                    class="me-auto text-12-regular leading-[var(--line-height-compact)] tabular-nums text-v2-text-text-muted"
                    role="timer"
                    aria-live="off"
                  >
                    {ctx.t("expires", { time: countdown(remaining()) })}
                  </span>
                  <div class="ms-auto flex items-center gap-2">
                    <Button variant="ghost" onClick={load}>
                      {ctx.t("refresh")}
                    </Button>
                    <Button variant="neutral" icon={copied() === "done" ? "check" : "copy"} onClick={copy}>
                      {ctx.t(copied() === "done" ? "common.copied" : "copyLink")}
                    </Button>
                  </div>
                </div>
                <Show when={pairing().links.length > 1}>
                  <div class="flex flex-col gap-1" role="radiogroup" aria-label={ctx.t("dialog.links")}>
                    <For each={pairing().links}>
                      {(link, index) => (
                        <button
                          type="button"
                          role="radio"
                          aria-checked={chosen()?.address === link.address}
                          class="flex min-w-0 cursor-pointer items-center gap-2 rounded-md border border-transparent px-2 py-1.5 text-start hover:bg-v2-background-bg-layer-01 aria-checked:border-v2-border-border-strong aria-checked:bg-v2-background-bg-layer-01"
                          onClick={() => {
                            setCopied("idle")
                            setPicked(link.address)
                          }}
                        >
                          <span class="shrink-0 text-12-medium text-v2-text-text-base">
                            {`${index() + 1}. ${ctx.t(`method.${addressMethod(link.address)}`)}`}
                          </span>
                          <span class="min-w-0 flex-1 truncate text-12-regular text-v2-text-text-muted">
                            {link.address}
                          </span>
                        </button>
                      )}
                    </For>
                  </div>
                </Show>
                <Show when={pairing().links.some((link) => addressMethod(link.address) === "tailscale")}>
                  <p class="text-12-regular text-v2-text-text-muted">{ctx.t("worker.tailscale")}</p>
                </Show>
              </>
            )}
          </Match>
          <Match when={view().kind === "loading"}>
            <div class={`${frame} flex items-center justify-center bg-v2-background-bg-layer-01 p-6`} role="status">
              <Loader class="size-5 text-v2-icon-icon-muted" />
            </div>
          </Match>
          <Match when={view().kind === "unreachable"}>
            <div
              class={`${frame} flex flex-col items-center justify-center gap-3 bg-v2-background-bg-layer-01 p-6 text-center`}
            >
              <p class="text-12-regular text-v2-text-text-base" role="alert">
                {ctx.t("worker.unreachable")}
              </p>
            </div>
          </Match>
          <Match when={view().kind === "failed"}>
            <div
              class={`${frame} flex flex-col items-center justify-center gap-3 bg-v2-background-bg-layer-01 p-6 text-center`}
            >
              <p class="text-text-danger-base" role="alert">
                {ctx.t("worker.error")}
              </p>
              <Button variant="neutral" onClick={load}>
                {ctx.t("retry")}
              </Button>
            </div>
          </Match>
        </Switch>
        <Show when={copied() === "failed"}>
          <p class="text-text-danger-base" role="alert">
            {ctx.t("copy.error")}
          </p>
        </Show>
      </DialogBody>
    </Dialog>
  )
}
