import { expect } from "bun:test"
import { Credential } from "@opencode/core/credential"
import { Integration } from "@opencode/core/integration"
import { Provider } from "@opencode/core/provider"
import { UsageSubscription } from "@opencode/core/usage-subscription"
import { Money } from "@opencode/schema/money"
import { Effect, Exit, Layer } from "effect"
import { TestClock } from "effect/testing"
import { HttpClient, type HttpClientRequest, HttpClientResponse } from "effect/http"
import { testEffect } from "./lib/effect"

const it = testEffect(Layer.empty)

const unused = () => Effect.die("unused")

const provider = (id: string, settings: Provider.Settings, activation: Provider.Info["activation"] = "auto") =>
  ({
    ...Provider.Info.empty(Provider.ID.make(id)),
    name: `Name of ${id}`,
    activation,
    settings,
  }) satisfies Provider.Info

const usage = {
  active: true,
  limits: { weeklyInputTokens: 60_000_000, dailyInputTokens: null, dailyImages: 100 },
  dailyImages: { used: 3, remaining: 97, percentUsed: 0.03, resetAt: 1794700800000 },
  dailyInputTokens: null,
  weeklyInputTokens: { used: 26_128_063, remaining: 33_871_937, percentUsed: 0.4354, resetAt: 1794787200000 },
  state: "active",
}

/** Asks UsageSubscription for a location with `providers` loaded, whose stored integration key is `stored`. */
const ask = <A>(
  run: (subscriptions: UsageSubscription.Interface) => Effect.Effect<A, UsageSubscription.UnavailableError>,
  providers: readonly Provider.Info[],
  respond: (url: string, request: HttpClientRequest.HttpClientRequest) => Response,
  requests: HttpClientRequest.HttpClientRequest[] = [],
  stored?: string,
) =>
  Effect.flatMap(UsageSubscription.Service, run).pipe(
    Effect.provide(
      UsageSubscription.layer.pipe(
        Layer.provide(
          Layer.mergeAll(
            Layer.mock(Provider.Service, { all: () => Effect.succeed(providers) }),
            Layer.mock(Integration.Service, {
              revision: () => 0,
              get: unused,
              connection: {
                active: () =>
                  Effect.succeed(
                    stored === undefined
                      ? undefined
                      : {
                          type: "credential" as const,
                          id: Credential.ID.make("nanogpt"),
                          label: "NanoGPT",
                          method: "key" as const,
                        },
                  ),
                resolve: () =>
                  Effect.succeed(stored === undefined ? undefined : Credential.Key.make({ type: "key", key: stored })),
                key: unused,
                external: unused,
                activate: unused,
                remove: unused,
                status: unused,
              },
              oauth: { connect: unused, status: unused, complete: unused, cancel: unused },
              command: { connect: unused, status: unused, cancel: unused },
            }),
            Layer.succeed(
              HttpClient.HttpClient,
              HttpClient.make((request: HttpClientRequest.HttpClientRequest) =>
                Effect.sync(() => {
                  requests.push(request)
                  return HttpClientResponse.fromWeb(request, respond(request.url, request))
                }),
              ),
            ),
          ),
        ),
      ),
    ),
  )

const list = (
  providers: readonly Provider.Info[],
  respond: (url: string, request: HttpClientRequest.HttpClientRequest) => Response,
  requests: HttpClientRequest.HttpClientRequest[] = [],
  stored?: string,
) => ask((subscriptions) => subscriptions.list(), providers, respond, requests, stored)

it.effect("reads a NanoGPT subscription's allowances with the key the provider is configured with", () =>
  Effect.gen(function* () {
    const requests: HttpClientRequest.HttpClientRequest[] = []
    const subscriptions = yield* list(
      [
        provider("nanogpt-sub", { baseURL: "https://nano-gpt.com/api/subscription/v1", apiKey: "sub-key" }),
        provider("openrouter", { baseURL: "https://openrouter.ai/api/v1", apiKey: "other-key" }),
      ],
      () => Response.json(usage),
      requests,
    )

    expect(subscriptions).toEqual([
      {
        providerID: Provider.ID.make("nanogpt-sub"),
        name: "Name of nanogpt-sub",
        active: true,
        meters: [
          { unit: "input_tokens", window: "weekly", used: 26_128_063, limit: 60_000_000, resetsAt: 1794787200000 },
          { unit: "images", window: "daily", used: 3, limit: 100, resetsAt: 1794700800000 },
        ],
      },
    ])
    // Each key goes only to its own provider's origin; OpenRouter's answer here is not one it reads, so it adds none.
    expect(requests.map((request) => [request.url, request.headers.authorization])).toEqual([
      ["https://nano-gpt.com/api/subscription/v1/usage", "Bearer sub-key"],
      ["https://openrouter.ai/api/v1/key", "Bearer other-key"],
    ])
  }),
)

it.effect("asks NanoGPT's own origin whatever path the provider's baseURL has", () =>
  Effect.gen(function* () {
    const requests: HttpClientRequest.HttpClientRequest[] = []
    yield* list(
      [provider("nanogpt", { baseURL: "https://nano-gpt.com/api/v1", apiKey: "key" })],
      () => Response.json(usage),
      requests,
    )

    expect(requests.map((request) => request.url)).toEqual(["https://nano-gpt.com/api/subscription/v1/usage"])
  }),
)

it.effect("falls back to the key stored for the provider's integration", () =>
  Effect.gen(function* () {
    const requests: HttpClientRequest.HttpClientRequest[] = []
    yield* list(
      [provider("nanogpt-sub", { baseURL: "https://nano-gpt.com/api/subscription/v1" })],
      () => Response.json(usage),
      requests,
      "stored-key",
    )

    expect(requests.map((request) => request.headers.authorization)).toEqual(["Bearer stored-key"])
  }),
)

it.effect("lists nothing and sends no key without a NanoGPT provider, a key, or an enabled provider", () =>
  Effect.gen(function* () {
    const requests: HttpClientRequest.HttpClientRequest[] = []
    const subscriptions = yield* list(
      [
        provider("lookalike", { baseURL: "https://nano-gpt.com.example.org/v1", apiKey: "key" }),
        provider("keyless", { baseURL: "https://nano-gpt.com/api/subscription/v1", apiKey: "" }),
        provider("off", { baseURL: "https://nano-gpt.com/api/subscription/v1", apiKey: "key" }, "disabled"),
        provider("unset", {}),
      ],
      () => Response.json(usage),
      requests,
    )

    expect(subscriptions).toEqual([])
    expect(requests).toEqual([])
  }),
)

it.effect("keeps the usage of providers that answer when another's key is refused", () =>
  Effect.gen(function* () {
    const subscriptions = yield* list(
      [
        provider("bad", { baseURL: "https://nano-gpt.com/api/subscription/v1", apiKey: "bad-key" }),
        provider("good", { baseURL: "https://nano-gpt.com/api/subscription/v1", apiKey: "good-key" }),
      ],
      (_url, request) =>
        request.headers.authorization === "Bearer bad-key"
          ? new Response("unauthorized", { status: 401 })
          : Response.json(usage),
    )

    expect(subscriptions.map((subscription) => subscription.providerID)).toEqual([Provider.ID.make("good")])
  }),
)

it.effect("reports usage NanoGPT refuses as unavailable", () =>
  Effect.gen(function* () {
    const exit = yield* list(
      [provider("nanogpt-sub", { baseURL: "https://nano-gpt.com/api/subscription/v1", apiKey: "bad" })],
      () => new Response("unauthorized", { status: 401 }),
    ).pipe(Effect.exit)

    expect(Exit.isFailure(exit)).toBe(true)
    expect(String(exit)).toContain("UsageSubscription.UnavailableError")
  }),
)

it.effect("reads what the provider's key used by model over the last 30 UTC days", () =>
  Effect.gen(function* () {
    yield* TestClock.setTime(Date.parse("2026-11-14T15:22:35.000Z"))
    const requests: HttpClientRequest.HttpClientRequest[] = []
    const histories = yield* ask(
      (subscriptions) => subscriptions.history(),
      [provider("nanogpt-sub", { baseURL: "https://nano-gpt.com/api/subscription/v1", apiKey: "sub-key" })],
      () =>
        Response.json({
          scope: "current_key",
          from: "2026-10-16",
          to: "2026-11-14",
          totals: { requests: 2 },
          byModel: [
            {
              model: "DeepSeek V4 Pro",
              requests: 1,
              costUsd: 0.5,
              refundedUsd: 0.25,
              netCostUsd: 0.25,
              inputTokens: 61_574,
              outputTokens: 89,
              cacheCreationInputTokens: null,
              totalTokens: 61_663,
            },
          ],
        }),
      requests,
    )

    expect(histories).toEqual([
      {
        providerID: Provider.ID.make("nanogpt-sub"),
        name: "Name of nanogpt-sub",
        from: "2026-10-16",
        to: "2026-11-14",
        models: [
          {
            model: "DeepSeek V4 Pro",
            requests: 1,
            tokens: { input: 61_574, output: 89 },
            cost: Money.USD.make(0.25),
          },
        ],
      },
    ])
    expect(requests.map((request) => [request.url, request.headers.authorization])).toEqual([
      ["https://nano-gpt.com/api/v1/usage?from=2026-10-16&to=2026-11-14", "Bearer sub-key"],
    ])
  }),
)

it.effect("an OpenRouter key's spending limit and the account's credits are meters in dollars", () =>
  Effect.sync(() => {
    const now = Date.UTC(2026, 10, 19, 15)
    const key = { usage: 12, limit: 20, limit_reset: "monthly", usage_daily: 1, usage_weekly: 3, usage_monthly: 9 }

    expect(UsageSubscription.openRouterMeters(key, { total_credits: 10, total_usage: 4 }, now)).toEqual([
      { unit: "usd", window: "monthly", used: 9, limit: 20, resetsAt: Date.UTC(2026, 11, 1) },
      { unit: "usd", window: "total", used: 4, limit: 10 },
    ])
    expect(UsageSubscription.openRouterMeters({ usage: 2, limit: null }, undefined, now)).toEqual([])
    expect(UsageSubscription.openRouterMeters({ usage: 2, limit: 5, limit_reset: null }, undefined, now)).toEqual([
      { unit: "usd", window: "total", used: 2, limit: 5 },
    ])
  }),
)

it.effect("a limit resets at the next UTC midnight, Monday or first of the month", () =>
  Effect.sync(() => {
    // A Thursday afternoon.
    const now = Date.UTC(2026, 10, 19, 15)

    expect(UsageSubscription.nextReset("daily", now)).toBe(Date.UTC(2026, 10, 20))
    expect(UsageSubscription.nextReset("weekly", now)).toBe(Date.UTC(2026, 10, 23))
    expect(UsageSubscription.nextReset("monthly", now)).toBe(Date.UTC(2026, 11, 1))
  }),
)

it.effect("reads the OpenCode Go allowance as percentage meters, marking a paused window", () =>
  Effect.gen(function* () {
    const requests: HttpClientRequest.HttpClientRequest[] = []
    const window = (status: string, percent: number, resetsAt: string) => ({ status, percent, resetsAt })
    const subscriptions = yield* list(
      [provider("opencode-go", { apiKey: "go-key" })],
      () =>
        Response.json({
          usage: {
            rolling: window("ok", 30, "2026-11-21T15:00:00.000Z"),
            weekly: window("rate-limited", 100, "2026-11-23T00:00:00.000Z"),
            monthly: window("ok", 50, "2026-12-01T00:00:00.000Z"),
          },
        }),
      requests,
    )

    expect(subscriptions).toEqual([
      {
        providerID: Provider.ID.make("opencode-go"),
        name: "Name of opencode-go",
        active: true,
        meters: [
          {
            unit: "percent",
            window: "rolling",
            used: 30,
            limit: 100,
            resetsAt: Date.parse("2026-11-21T15:00:00.000Z"),
            limited: false,
          },
          {
            unit: "percent",
            window: "weekly",
            used: 100,
            limit: 100,
            resetsAt: Date.parse("2026-11-23T00:00:00.000Z"),
            limited: true,
          },
          {
            unit: "percent",
            window: "monthly",
            used: 50,
            limit: 100,
            resetsAt: Date.parse("2026-12-01T00:00:00.000Z"),
            limited: false,
          },
        ],
      },
    ])
    expect(requests.map((request) => [request.url, request.headers.authorization])).toEqual([
      ["https://opencode.ai/inference/go/v1/usage", "Bearer go-key"],
    ])
  }),
)

it.effect("a key OpenCode Go doesn't cover reports an inactive plan", () =>
  Effect.gen(function* () {
    const subscriptions = yield* list([provider("opencode-go", { apiKey: "zen-key" })], () =>
      Response.json({ type: "error", error: { type: "EntitlementError" } }, { status: 403 }),
    )

    expect(subscriptions.map((item) => [item.active, item.meters.length])).toEqual([[false, 0]])
  }),
)
