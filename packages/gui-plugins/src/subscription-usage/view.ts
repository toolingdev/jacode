import type {
  SessionStatsModelUsage,
  UsageSubscriptionHistory,
  UsageSubscriptionInfo,
  UsageSubscriptionMeter,
} from "@opencode/client/promise"

/** One allowance as the header menu lists it. */
export type MeterRow = {
  readonly key: string
  readonly providerID: string
  readonly unit: UsageSubscriptionMeter["unit"]
  readonly window: UsageSubscriptionMeter["window"]
  readonly used: number
  readonly limit: number
  /** How much of the allowance is used, from 0 to 100. */
  readonly percent: number
  /** When it refills; absent for one that never does, such as prepaid credits. */
  readonly resetsAt: number | undefined
  /** The provider refuses requests until it refills. */
  readonly limited: boolean
}

/** Every allowance of the loaded subscriptions, in the order the server lists them. */
export function meterRows(subscriptions: readonly UsageSubscriptionInfo[]): readonly MeterRow[] {
  return subscriptions.flatMap((subscription) =>
    subscription.meters.map((meter) => ({
      key: `${subscription.providerID}\n${meter.unit}\n${meter.window}`,
      providerID: subscription.providerID,
      unit: meter.unit,
      window: meter.window,
      used: meter.used,
      limit: meter.limit,
      percent: meter.limit > 0 ? Math.min(100, Math.round((meter.used / meter.limit) * 100)) : 100,
      resetsAt: meter.resetsAt,
      limited: meter.limited === true,
    })),
  )
}

/**
 * The allowance the header shows: of the chat's own provider when it reports one, since another provider's allowance
 * says nothing about this chat; then the token allowance closest to its limit, since that one stops chat first.
 */
export function headline(rows: readonly MeterRow[], providerID?: string): MeterRow | undefined {
  const own = rows.filter((row) => row.providerID === providerID)
  const pool = own.length > 0 ? own : rows
  const tokens = pool.filter((row) => row.unit === "input_tokens")

  return (tokens.length > 0 ? tokens : pool).toSorted((a, b) => b.percent - a.percent)[0]
}

/** One model of the 30-day history as the header menu lists it. */
export type ModelRow = {
  readonly key: string
  readonly model: string
  readonly requests: number
  readonly input: number
  readonly output: number
  readonly cost: number
}

/** Every model the histories recorded, the one that used the most tokens first. */
export function modelRows(histories: readonly UsageSubscriptionHistory[]): readonly ModelRow[] {
  return histories
    .flatMap((history) =>
      history.models.map((entry) => ({
        key: `${history.providerID}\n${entry.model}`,
        model: entry.model,
        requests: entry.requests,
        input: entry.tokens.input,
        output: entry.tokens.output,
        cost: entry.cost,
      })),
    )
    .toSorted((a, b) => b.input + b.output - (a.input + a.output))
}

/** Calls, tokens and money over the usage page's range. */
export type Tally = {
  readonly steps: number
  readonly input: number
  readonly output: number
  readonly cost: number
}

/** One model's calls over the usage page's range, across every computer. */
export type LocalModelRow = Tally & { readonly key: string; readonly model: string }

/** What one computer reports for the usage page. */
export type Computer = {
  readonly id: string
  readonly name: string
  readonly subscriptions: readonly UsageSubscriptionInfo[]
  readonly histories: readonly UsageSubscriptionHistory[]
  readonly stats: readonly SessionStatsModelUsage[]
  readonly names: ReadonlyMap<string, string>
}

/** One provider's card on the usage page: its plan once, and its use on each computer. */
export type ProviderCard = {
  readonly providerID: string
  readonly name: string
  /** Undefined when no computer's reader knows the provider, so its plan is not reported. */
  readonly active: boolean | undefined
  readonly meters: readonly MeterRow[]
  /** What the provider itself counted for the key, which includes use outside this app; undefined when it doesn't say. */
  readonly recorded: Tally | undefined
  readonly total: Tally
  /** Each computer that used the provider, busiest first. */
  readonly computers: readonly (Tally & { readonly id: string; readonly name: string })[]
  readonly models: readonly LocalModelRow[]
}

/**
 * A card for every provider that any computer reports a plan for or used over the range, so a new provider or computer
 * needs no change here. A plan shows once: computers sharing a provider account report the same allowance, so the first
 * computer that reports it wins. Providers with a reported plan come first, then the busiest.
 */
export function providerCards(computers: readonly Computer[]): readonly ProviderCard[] {
  const ids = [
    ...new Set(
      computers.flatMap((computer) => [
        ...computer.subscriptions.map((item) => item.providerID),
        ...computer.histories.map((item) => item.providerID),
        ...computer.stats.map((item) => item.model.providerID),
      ]),
    ),
  ]

  const plans = computers.flatMap((computer) => computer.subscriptions)

  return ids
    .map((providerID) => {
      const subscription = plans.find((item) => item.providerID === providerID)
      const history = computers.flatMap((computer) => computer.histories).find((item) => item.providerID === providerID)

      const used = computers.map((computer) => ({
        id: computer.id,
        name: computer.name,
        stats: computer.stats.filter((item) => item.model.providerID === providerID),
      }))

      const all = used.flatMap((entry) => entry.stats)

      // Stats count each variant of a model apart; a card lists the model once.
      const models = [...new Set(all.map((item) => item.model.id))]
        .map((model) => ({
          key: `${providerID}\n${model}`,
          model,
          ...tally(all.filter((item) => item.model.id === model)),
        }))
        .toSorted(busiest)

      return {
        providerID,
        name:
          subscription?.name ??
          computers.map((computer) => computer.names.get(providerID)).find((name) => name !== undefined) ??
          providerID,
        active: subscription?.active,
        meters: subscription ? meterRows([subscription]) : [],
        recorded: history
          ? history.models.reduce(
              (sum, item) => ({
                steps: sum.steps + item.requests,
                input: sum.input + item.tokens.input,
                output: sum.output + item.tokens.output,
                cost: sum.cost + item.cost,
              }),
              { steps: 0, input: 0, output: 0, cost: 0 },
            )
          : undefined,
        total: tally(all),
        computers: used
          .flatMap((entry) =>
            entry.stats.length > 0 ? [{ id: entry.id, name: entry.name, ...tally(entry.stats) }] : [],
          )
          .toSorted(busiest),
        models,
      }
    })
    .toSorted((a, b) => rank(a) - rank(b) || busiest(a.total, b.total))

  // Reporting providers keep the order the computers list them in; the rest follow.
  function rank(card: { readonly providerID: string }) {
    const index = plans.findIndex((item) => item.providerID === card.providerID)

    return index === -1 ? plans.length : index
  }
}

function tally(stats: readonly SessionStatsModelUsage[]): Tally {
  return {
    steps: stats.reduce((sum, item) => sum + item.steps, 0),
    input: stats.reduce((sum, item) => sum + item.tokens.input, 0),
    output: stats.reduce((sum, item) => sum + item.tokens.output, 0),
    cost: stats.reduce((sum, item) => sum + item.cost, 0),
  }
}

function busiest(a: Tally, b: Tally) {
  return b.input + b.output - (a.input + a.output)
}
