import { describe, expect, test } from "bun:test"
import type { UsageSubscriptionHistory, UsageSubscriptionInfo } from "@opencode/client/promise"
import { headline, meterRows, modelRows, providerCards, type Computer } from "./view"

const nanogpt: UsageSubscriptionInfo[] = [
  {
    providerID: "nanogpt-sub",
    name: "NanoGPT Subscription",
    active: true,
    meters: [
      { unit: "images", window: "daily", used: 90, limit: 100, resetsAt: 1794700800000 },
      { unit: "input_tokens", window: "weekly", used: 26_128_063, limit: 60_000_000, resetsAt: 1794787200000 },
    ],
  },
]

describe("subscription usage view", () => {
  test("lists every allowance with a rounded percent", () => {
    expect(meterRows(nanogpt).map((row) => [row.unit, row.window, row.percent])).toEqual([
      ["images", "daily", 90],
      ["input_tokens", "weekly", 44],
    ])
  })

  test("caps an overdrawn allowance at 100 and treats an empty limit as used up", () => {
    const rows = meterRows([
      {
        providerID: "p",
        name: "P",
        active: true,
        meters: [
          { unit: "input_tokens", window: "weekly", used: 70, limit: 60, resetsAt: 1 },
          { unit: "input_tokens", window: "daily", used: 0, limit: 0, resetsAt: 1 },
        ],
      },
    ])

    expect(rows.map((row) => row.percent)).toEqual([100, 100])
  })

  test("headlines the fullest token allowance over a fuller image allowance", () => {
    expect(headline(meterRows(nanogpt))).toMatchObject({ unit: "input_tokens", window: "weekly", percent: 44 })
  })

  test("headlines an image allowance when the subscription has no token allowance", () => {
    const images: UsageSubscriptionInfo[] = [
      {
        providerID: "p",
        name: "P",
        active: true,
        meters: [{ unit: "images", window: "daily", used: 5, limit: 10, resetsAt: 1 }],
      },
    ]

    expect(headline(meterRows(images))).toMatchObject({ unit: "images", percent: 50 })
  })

  test("has no headline without subscriptions", () => {
    expect(headline(meterRows([]))).toBeUndefined()
  })

  test("lists the history's models by the tokens they used, most first", () => {
    const histories: UsageSubscriptionHistory[] = [
      {
        providerID: "nanogpt-sub",
        name: "NanoGPT Subscription",
        from: "2026-10-16",
        to: "2026-11-14",
        models: [
          { model: "DeepSeek V4 Flash", requests: 1, tokens: { input: 6, output: 2 }, cost: 0 },
          { model: "DeepSeek V4 Pro", requests: 1, tokens: { input: 61_574, output: 89 }, cost: 0.25 },
        ],
      },
    ]

    expect(modelRows(histories)).toEqual([
      {
        key: "nanogpt-sub\nDeepSeek V4 Pro",
        model: "DeepSeek V4 Pro",
        requests: 1,
        input: 61_574,
        output: 89,
        cost: 0.25,
      },
      { key: "nanogpt-sub\nDeepSeek V4 Flash", model: "DeepSeek V4 Flash", requests: 1, input: 6, output: 2, cost: 0 },
    ])
  })
})

describe("header allowance", () => {
  test("prefers the chat's own provider over a fuller one elsewhere", () => {
    const rows = meterRows([
      ...nanogpt,
      {
        providerID: "opencode-go",
        name: "OpenCode Go",
        active: true,
        meters: [{ unit: "percent", window: "weekly", used: 2, limit: 100 }],
      },
    ])

    expect(headline(rows, "opencode-go")?.key).toBe("opencode-go\npercent\nweekly")
    expect(headline(rows, "elsewhere")?.key).toBe("nanogpt-sub\ninput_tokens\nweekly")
  })
})

describe("provider cards", () => {
  const model = (providerID: string, id: string, input: number, steps = 1) => ({
    model: { providerID, id },
    steps,
    tokens: { input, output: 10, reasoning: 0, cache: { read: 0, write: 0 } },
    cost: 0,
  })

  const computer = (id: string, rest: Partial<Computer>): Computer => ({
    id,
    name: `Name of ${id}`,
    subscriptions: [],
    histories: [],
    stats: [],
    names: new Map(),
    ...rest,
  })

  test("shows a shared plan once, splits use by computer, and lists each model once", () => {
    const cards = providerCards([
      computer("mac", {
        subscriptions: nanogpt,
        stats: [model("opencode-go", "deepseek-v4-pro", 300, 2), model("opencode-go", "deepseek-v4-pro", 200)],
        names: new Map([["opencode-go", "OpenCode Go"]]),
      }),
      computer("worker", {
        subscriptions: nanogpt,
        stats: [model("opencode-go", "kimi-k3", 900), model("zai", "glm", 50)],
      }),
    ])

    expect(
      cards.map((card) => [card.name, card.active, card.meters.length, card.total.steps, card.total.input]),
    ).toEqual([
      ["NanoGPT Subscription", true, 2, 0, 0],
      ["OpenCode Go", undefined, 0, 4, 1400],
      ["zai", undefined, 0, 1, 50],
    ])
    expect(cards[1]?.computers.map((row) => [row.id, row.steps])).toEqual([
      ["worker", 1],
      ["mac", 3],
    ])
    expect(cards[1]?.models.map((row) => [row.model, row.steps])).toEqual([
      ["kimi-k3", 1],
      ["deepseek-v4-pro", 3],
    ])
  })

  test("sums what the provider counted for the key", () => {
    const cards = providerCards([
      computer("mac", {
        histories: [
          {
            providerID: "nanogpt-sub",
            name: "NanoGPT",
            from: "2026-11-05",
            to: "2026-12-04",
            models: [
              { model: "a", requests: 3, tokens: { input: 100, output: 5 }, cost: 0 },
              { model: "b", requests: 2, tokens: { input: 50, output: 5 }, cost: 0.5 },
            ],
          },
        ],
      }),
    ])

    expect(cards[0]?.recorded).toEqual({ steps: 5, input: 150, output: 10, cost: 0.5 })
  })
})
