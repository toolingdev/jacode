import { createKeyed, createLatest, usePlugin } from "@opencode/plugin/gui"
import { useI18n } from "@opencode/ui/context/i18n"
import { ProgressCircle } from "@opencode/ui/progress-circle"
import { createMemo, createSignal, For, Match, onCleanup, Show, Switch } from "solid-js"
import type definition from "./index"
import { providerCards, type MeterRow, type ProviderCard } from "./view"

// Each card lists this many models per list, busiest first, so the next provider stays in reach.
const TOP_MODELS = 5

// How often, and how many times, the page looks again for plans a just-started server hasn't loaded yet.
const RETRY_MS = 4_000
const RETRIES = 3

// The range the cards count over, which is also the range providers report their history for.
const RANGE_MS = 30 * 24 * 60 * 60 * 1_000

/**
 * Fork feature: every provider on one settings page, one card each. A card holds what the provider's plan reports, what
 * the provider recorded for the key, and what this computer counted itself, so a provider without a usage reader still
 * shows what it was used for.
 */
export default function UsagePage() {
  const ctx = usePlugin<typeof definition>()
  const ui = ctx.ui
  const i18n = useI18n()

  const refs = createMemo(() => ctx.servers.list().flatMap((id) => ctx.servers.get(id) ?? []))
  const [picked, setPicked] = createSignal<string>()

  // The picked computer, else the routed chat's, else the app's own: Settings can open without a chat.
  const server = createMemo(
    () =>
      refs().find((ref) => ref.id === picked()) ??
      ctx.sessions.current()?.server ??
      refs().find((ref) => ref.builtin) ??
      refs()[0],
  )
  const [tick, setTick] = createSignal(0)

  const usage = createLatest(
    () => server()?.connected && JSON.stringify([server()?.id, tick()]),
    async (_key, signal) => {
      const current = server()
      const location = current?.data.location.default()

      if (!current || !location) return
      const client = current.client
      const [subscriptions, histories, stats] = await Promise.all([
        client.experimental.usage.subscriptions({ location }, { signal }).then((output) => output.data),
        client.experimental.usage.history({ location }, { signal }).then(
          (output) => output.data,
          () => [],
        ),
        client.experimental.session.stats({ from: Date.now() - RANGE_MS, tools: "none" }, { signal }).then(
          (output) => output.models,
          () => [],
        ),
        current.data.location.provider.sync(location).catch(() => undefined),
      ])
      const names = new Map(
        (current.data.location.provider.list(location) ?? []).map((provider) => [provider.id as string, provider.name]),
      )

      return providerCards({ subscriptions, histories, stats, names })
    },
  )

  // Plugins load asynchronously, so a just-started server may not have its usage readers yet: while a card says its
  // plan isn't reported, look again a few times.
  const [retries, setRetries] = createSignal(0)
  createKeyed(
    () => {
      const cards = usage.latest

      return (
        cards &&
        !usage.loading &&
        retries() < RETRIES &&
        cards.some((card) => card.active === undefined) &&
        JSON.stringify([server()?.id, tick()])
      )
    },
    () => {
      const timer = setTimeout(() => {
        setRetries((value) => value + 1)
        setTick((value) => value + 1)
      }, RETRY_MS)
      onCleanup(() => clearTimeout(timer))
    },
  )

  return (
    <ui.SettingsLayout
      title={ctx.t("page.title")}
      description={ctx.t("page.description")}
      actions={
        <div class="flex items-center gap-2">
          <Show when={refs().length > 1}>
            <ui.Select
              label={ctx.t("page.server")}
              options={refs().map((ref) => ({ value: ref.id, label: ref.name }))}
              value={server()?.id}
              onChange={setPicked}
            />
          </Show>
          <ui.Button
            variant="neutral"
            size="small"
            icon="reset"
            disabled={usage.loading}
            onClick={() => setTick((value) => value + 1)}
          >
            {ctx.t("page.refresh")}
          </ui.Button>
        </div>
      }
    >
      <Switch>
        <Match when={usage.latest && usage.latest.length > 0 && usage.latest}>
          {(cards) => <For each={cards()}>{(card) => <Card card={card} locale={i18n.locale()} />}</For>}
        </Match>
        <Match when={usage.error !== undefined}>
          <ui.SettingsSection>
            <ui.SettingsRow title={ctx.t("page.failed")} />
          </ui.SettingsSection>
        </Match>
        <Match when={usage.latest}>
          <ui.SettingsSection>
            <ui.SettingsRow title={ctx.t("page.empty")} />
          </ui.SettingsSection>
        </Match>
        <Match when={true}>
          <ui.SettingsSection>
            <ui.SettingsRow title={ctx.t("page.loading")}>
              <ui.Loader />
            </ui.SettingsRow>
          </ui.SettingsSection>
        </Match>
      </Switch>
    </ui.SettingsLayout>
  )
}

function Card(props: { card: ProviderCard; locale: string }) {
  const ctx = usePlugin<typeof definition>()
  const ui = ctx.ui
  const amount = createMemo(
    () => new Intl.NumberFormat(props.locale, { notation: "compact", maximumFractionDigits: 1 }),
  )
  const usd = createMemo(() => new Intl.NumberFormat(props.locale, { style: "currency", currency: "USD" }))
  const time = createMemo(
    () =>
      new Intl.DateTimeFormat(props.locale, {
        weekday: "short",
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "numeric",
      }),
  )

  const calls = (row: { steps: number; input: number; output: number; cost: number }) =>
    ctx.t("card.calls", {
      count: row.steps.toLocaleString(props.locale),
      input: amount().format(row.input),
      output: amount().format(row.output),
    }) + (row.cost > 0 ? ` · ${usd().format(row.cost)}` : "")

  const figure = (row: MeterRow) =>
    row.unit === "percent"
      ? `${row.percent}%`
      : `${(row.unit === "usd" ? usd() : amount()).format(row.used)} / ${(row.unit === "usd" ? usd() : amount()).format(row.limit)} · ${row.percent}%`

  return (
    <ui.SettingsSection title={props.card.name}>
      <Switch>
        <Match when={props.card.active === undefined}>
          <ui.SettingsRow title={ctx.t("card.unreported")} description={ctx.t("card.unreported.description")} />
        </Match>
        <Match when={props.card.active === false}>
          <ui.SettingsRow title={<span class="text-v2-state-fg-danger">{ctx.t("card.inactive")}</span>} />
        </Match>
      </Switch>
      <For each={props.card.meters}>
        {(row) => (
          <ui.SettingsRow
            title={ctx.t(`meter.${row.unit}.${row.window}`)}
            description={
              row.limited ? (
                <span class="text-v2-state-fg-danger">{ctx.t("limited")}</span>
              ) : (
                row.resetsAt !== undefined && ctx.t("resets", { time: time().format(row.resetsAt) })
              )
            }
          >
            <span class="flex items-center gap-2 tabular-nums text-v2-text-text-base">
              {figure(row)}
              <ProgressCircle appearance="compact" size={16} percentage={row.percent} leveled />
            </span>
          </ui.SettingsRow>
        )}
      </For>
      <ui.SettingsRow
        title={ctx.t("card.local")}
        description={props.card.local.steps > 0 ? calls(props.card.local) : ctx.t("card.local.none")}
      />
      <For each={props.card.local.models.slice(0, TOP_MODELS)}>
        {(row) => (
          <ui.SettingsRow
            title={<span class="pl-3 text-v2-text-text-muted">{row.model}</span>}
            description={<span class="pl-3">{calls(row)}</span>}
          />
        )}
      </For>
      <Show when={props.card.recorded.length > 0}>
        <ui.SettingsRow title={ctx.t("card.recorded")} />
        <For each={props.card.recorded.slice(0, TOP_MODELS)}>
          {(row) => (
            <ui.SettingsRow
              title={<span class="pl-3 text-v2-text-text-muted">{row.model}</span>}
              description={
                <span class="pl-3">
                  {calls({ steps: row.requests, input: row.input, output: row.output, cost: row.cost })}
                </span>
              }
            />
          )}
        </For>
      </Show>
    </ui.SettingsSection>
  )
}
