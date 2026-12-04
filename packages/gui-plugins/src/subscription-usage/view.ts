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

/** One model's calls through this app over the dashboard's range. */
export type LocalModelRow = {
  readonly key: string
  readonly model: string
  readonly steps: number
  readonly input: number
  readonly output: number
  readonly cost: number
}

/** One provider's card on the usage page: what its plan reports, what it recorded, and what this app counted. */
export type ProviderCard = {
  readonly providerID: string
  readonly name: string
  /** Undefined when no reader knows the provider, so its plan is not reported. */
  readonly active: boolean | undefined
  readonly meters: readonly MeterRow[]
  readonly recorded: readonly ModelRow[]
  readonly local: {
    readonly steps: number
    readonly input: number
    readonly output: number
    readonly cost: number
    readonly models: readonly LocalModelRow[]
  }
}

/**
 * A card for every provider that reports a plan or that this app used over the range, so a new provider gets its card
 * without any change here. Providers with a reported plan come first, in the server's order, then the busiest.
 */
export function providerCards(input: {
  readonly subscriptions: readonly UsageSubscriptionInfo[]
  readonly histories: readonly UsageSubscriptionHistory[]
  readonly stats: readonly SessionStatsModelUsage[]
  readonly names: ReadonlyMap<string, string>
}): readonly ProviderCard[] {
  const ids = [
    ...new Set([
      ...input.subscriptions.map((item) => item.providerID as string),
      ...input.histories.map((item) => item.providerID as string),
      ...input.stats.map((item) => item.model.providerID as string),
    ]),
  ]

  return ids
    .map((providerID) => {
      const subscription = input.subscriptions.find((item) => item.providerID === providerID)
      // Stats count each variant of a model apart; a card lists the model once.
      const own = input.stats.filter((item) => item.model.providerID === providerID)
      const models = [...new Set(own.map((item) => item.model.id as string))]
        .map((id) => own.filter((item) => item.model.id === id))
        .map((group) => ({
          key: `${providerID}\n${group[0]?.model.id}`,
          model: (group[0]?.model.id ?? "") as string,
          steps: group.reduce((sum, item) => sum + item.steps, 0),
          input: group.reduce((sum, item) => sum + item.tokens.input, 0),
          output: group.reduce((sum, item) => sum + item.tokens.output, 0),
          cost: group.reduce((sum, item) => sum + item.cost, 0),
        }))
        .toSorted((a, b) => b.input + b.output - (a.input + a.output))

      return {
        providerID,
        name: subscription?.name ?? input.names.get(providerID) ?? providerID,
        active: subscription?.active,
        meters: subscription ? meterRows([subscription]) : [],
        recorded: modelRows(input.histories.filter((item) => item.providerID === providerID)),
        local: {
          steps: models.reduce((sum, item) => sum + item.steps, 0),
          input: models.reduce((sum, item) => sum + item.input, 0),
          output: models.reduce((sum, item) => sum + item.output, 0),
          cost: models.reduce((sum, item) => sum + item.cost, 0),
          models,
        },
      }
    })
    .toSorted((a, b) => rank(a) - rank(b) || b.local.input + b.local.output - (a.local.input + a.local.output))

  // Reporting providers keep the server's order; the rest follow, busiest first.
  function rank(card: { readonly providerID: string }) {
    const index = input.subscriptions.findIndex((item) => item.providerID === card.providerID)

    return index === -1 ? input.subscriptions.length : index
  }
}
