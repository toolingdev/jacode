import { createKeyed, createLatest, usePlugin, type ServerRef } from "@opencode/plugin/gui"
import { useI18n } from "@opencode/ui/context/i18n"
import { ProgressCircle } from "@opencode/ui/progress-circle"
import { createMemo, createSignal, For, Match, onCleanup, Show, Switch } from "solid-js"
import type definition from "./index"
import { providerCards, type Computer, type MeterRow, type ProviderCard, type Tally } from "./view"

// The range the cards count over, which is also the range providers report their history for.
const RANGE_MS = 30 * 24 * 60 * 60 * 1_000

// How often, and how many times, the page looks again for plans a just-started server hasn't loaded yet.
const RETRY_MS = 4_000

const RETRIES = 3

/**
 * Fork feature: every provider on one settings page, one card each, across every connected computer. A card holds the
 * provider's plan once, what each computer used it for, and what the provider itself counted, so a provider without a
 * usage reader still shows its use.
 */
export default function UsagePage() {
  const ctx = usePlugin<typeof definition>()
  const ui = ctx.ui

  // The app's own computer first, then the others in the order the app lists them.
  const servers = createMemo(() =>
    ctx.servers
      .list()
      .flatMap((id) => ctx.servers.get(id) ?? [])
      .filter((ref) => ref.connected)
      .toSorted((a, b) => Number(b.builtin) - Number(a.builtin)),
  )

  const [tick, setTick] = createSignal(0)

  const usage = createLatest(
    () => servers().length > 0 && JSON.stringify([servers().map((ref) => ref.id), tick()]),
    async (_key, signal) => {
      const refs = servers()
      const results = await Promise.allSettled(refs.map((ref) => read(ref, signal)))

      return {
        cards: providerCards(results.flatMap((result) => (result.status === "fulfilled" ? [result.value] : []))),
        unreachable: refs.filter((_ref, index) => results[index]?.status === "rejected").map((ref) => ref.name),
      }
    },
  )

  // Plugins load asynchronously, so a just-started server may not have its usage readers yet: while a card says its
  // plan isn't reported, look again a few times.
  const [retries, setRetries] = createSignal(0)
  createKeyed(
    () => {
      const latest = usage.latest

      return (
        latest &&
        !usage.loading &&
        retries() < RETRIES &&
        latest.cards.some((card) => card.active === undefined) &&
        JSON.stringify([tick()])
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
        <ui.Button
          variant="neutral"
          size="small"
          icon="reset"
          disabled={usage.loading}
          onClick={() => setTick((value) => value + 1)}
        >
          {ctx.t("page.refresh")}
        </ui.Button>
      }
    >
      <Switch>
        <Match when={usage.latest && usage.latest.cards.length > 0 && usage.latest}>
          {(latest) => (
            <>
              <For each={latest().cards}>{(card) => <Card card={card} />}</For>
              <Show when={latest().unreachable.length > 0}>
                <ui.SettingsSection>
                  <ui.SettingsRow title={ctx.t("page.unreachable")} description={latest().unreachable.join(", ")} />
                </ui.SettingsSection>
              </Show>
            </>
          )}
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

/** One computer's plans, provider records and 30 days of model calls; a failed history or stats read counts as none. */
async function read(ref: ServerRef, signal: AbortSignal): Promise<Computer> {
  const location = ref.data.location.default()

  if (!location) throw new Error(`${ref.name} has no location`)
  const client = ref.client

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
    ref.data.location.provider.sync(location).catch(() => undefined),
  ])

  return {
    id: ref.id,
    name: ref.name,
    subscriptions,
    histories,
    stats,
    names: new Map((ref.data.location.provider.list(location) ?? []).map((provider) => [provider.id, provider.name])),
  }
}

function Card(props: { card: ProviderCard }) {
  const ctx = usePlugin<typeof definition>()
  const ui = ctx.ui
  const i18n = useI18n()
  const [open, setOpen] = createSignal(false)

  const amount = createMemo(
    () => new Intl.NumberFormat(i18n.locale(), { notation: "compact", maximumFractionDigits: 1 }),
  )

  const usd = createMemo(() => new Intl.NumberFormat(i18n.locale(), { style: "currency", currency: "USD" }))

  const time = createMemo(
    () =>
      new Intl.DateTimeFormat(i18n.locale(), {
        weekday: "short",
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "numeric",
      }),
  )

  const calls = (row: Tally) =>
    ctx.t("card.calls", {
      count: row.steps.toLocaleString(i18n.locale()),
      input: amount().format(row.input),
      output: amount().format(row.output),
    }) + (row.cost > 0 ? ` · ${usd().format(row.cost)}` : "")

  const figure = (row: MeterRow) => {
    if (row.unit === "percent") return `${row.percent}%`
    const format = row.unit === "usd" ? usd() : amount()

    return `${format.format(row.used)} / ${format.format(row.limit)} · ${row.percent}%`
  }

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
              <Show when={!row.limited} fallback={<span class="text-v2-state-fg-danger">{ctx.t("limited")}</span>}>
                <Show when={row.resetsAt}>{(at) => ctx.t("resets", { time: time().format(at()) })}</Show>
              </Show>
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
        title={ctx.t("card.used")}
        description={props.card.total.steps > 0 ? calls(props.card.total) : ctx.t("card.used.none")}
      />
      <For each={props.card.computers}>
        {(row) => (
          <ui.SettingsRow
            title={<span class="pl-3 text-v2-text-text-muted">{row.name}</span>}
            description={<span class="pl-3">{calls(row)}</span>}
          />
        )}
      </For>
      <Show when={props.card.recorded}>
        {(recorded) => <ui.SettingsRow title={ctx.t("card.recorded")} description={calls(recorded())} />}
      </Show>
      <Show when={props.card.models.length > 0}>
        <ui.SettingsRow title={ctx.t("card.models", { count: props.card.models.length })}>
          <ui.Button variant="ghost" size="small" onClick={() => setOpen((value) => !value)}>
            {open() ? ctx.t("card.models.hide") : ctx.t("card.models.show")}
          </ui.Button>
        </ui.SettingsRow>
        <Show when={open()}>
          <For each={props.card.models}>
            {(row) => (
              <ui.SettingsRow
                title={<span class="pl-3 text-v2-text-text-muted">{row.model}</span>}
                description={<span class="pl-3">{calls(row)}</span>}
              />
            )}
          </For>
        </Show>
      </Show>
    </ui.SettingsSection>
  )
}
