import { expect, test } from "bun:test"
import type { ChoiceAnswer } from "@opencode/schema/generate"
import { Generate } from "../../src/generate"
import { DecisionsPlugin } from "../../src/plugin/decisions"

const answer = (name: string, choice: string, confidence: number) =>
  ({ type: "choice", name, choice, confidence, probabilities: [] }) satisfies ChoiceAnswer

const info = (
  id: string,
  input: number,
  output: number,
  options: { image?: boolean; context?: number; reasons?: boolean; provider?: string; released?: number } = {},
) => ({
  providerID: options.provider ?? "nano",
  id,
  name: id,
  cost: [{ input, output, cache: { read: 0, write: 0 } }],
  capabilities: { tools: true, input: options.image ? ["text", "image"] : ["text"], output: ["text"] },
  limit: { context: options.context ?? 100_000, output: 8_000 },
  time: { released: options.released ?? 0 },
  compatibility: options.reasons ? { reasoningField: "reasoning" } : undefined,
  variants: [],
})

// SAFETY: candidates reads only the fields info sets.
const build = (list: ReturnType<typeof info>[]) => DecisionsPlugin.candidates(list as never)

const pool = build([
  info("ultra-max", 60, 240, { reasons: true }),
  info("tiny", 0.01, 0.02),
  info("pro", 2, 4, { reasons: true }),
  info("mid", 0.5, 1),
  info("vision", 1, 2, { image: true }),
  info("flash", 0.1, 0.2),
])

const keys = (list: readonly { key: string }[]) => list.map((item) => item.key)
const never = () => false

test.each([
  [{ files: [{ uri: "data:image/png;base64,AAAA" }] }, true],
  [{ files: [{ uri: "file:///tmp/upload/photo.JPG" }] }, true],
  [{ files: [{ uri: "file:///tmp/abc", name: "diagram.webp" }] }, true],
  [{ files: [{ uri: "file:///tmp/notes.md" }] }, false],
  [{}, false],
])("an attachment is recognised as an image from its own description: %j", (prompt, expected) => {
  expect(DecisionsPlugin.hasImage(prompt)).toBe(expected)
})

test("an answer is acted on only when the decision model is sure enough", () => {
  const answers = [answer("task", "quick", 0.9), answer("size", "large", 0.55)]

  expect(DecisionsPlugin.sure(answers, "task", 0.7)?.choice).toBe("quick")
  expect(DecisionsPlugin.sure(answers, "size", 0.7)).toBeUndefined()
  expect(DecisionsPlugin.sure(answers, "size", 0.5)?.choice).toBe("large")
})

test("strength rises with price, reasoning and a stronger name, so free models can still be told apart", () => {
  const free = build([info("lite-chat", 0, 0), info("big-thinking", 0, 0, { reasons: true }), info("plain", 0, 0)])
  const strength = Object.fromEntries(free.map((item) => [item.key, item.strength]))

  expect(strength["nano/big-thinking"]).toBe(1)
  expect(strength["nano/lite-chat"]).toBe(0)
  expect(strength["nano/plain"]).toBe(0.5)
})

test("each kind of task gets a short list from its band of strength, and a set model is its whole list", () => {
  const lists = DecisionsPlugin.shortlists(pool, undefined, 0)

  expect(keys(lists.quick)[0]).toBe("nano/tiny")
  expect(keys(lists.hard)[0]).toBe("nano/ultra-max")
  expect(keys(lists.image)).toEqual(["nano/vision"])
  expect(lists.everyday.length).toBeGreaterThan(0)
  expect(keys(DecisionsPlugin.shortlists(pool, { hard: "nano/mid" }, 0).hard)).toEqual(["nano/mid"])
  // A model unable to hold the prompt is left out while others can; when none can, all stay.
  const roomy = build([info("small", 0.1, 0.1), info("roomy", 0.1, 0.1, { context: 400_000 })])
  expect(keys(DecisionsPlugin.shortlists(roomy, undefined, 150_000).everyday)).toEqual(["nano/roomy"])
  expect(DecisionsPlugin.shortlists(pool, undefined, 900_000).hard.length).toBeGreaterThan(0)
})

test("a list keeps to two models of one provider while other providers have some to offer", () => {
  const mixed = build([
    info("a1", 1, 1, { provider: "a" }),
    info("a2", 1, 1, { provider: "a" }),
    info("a3", 1, 1, { provider: "a" }),
    info("b1", 1, 1, { provider: "b" }),
  ])
  const everyday = DecisionsPlugin.shortlists(mixed, undefined, 0).everyday

  expect(everyday.filter((item) => item.ref.providerID === "a").length).toBeLessThanOrEqual(2)
})

test("the decision model is asked the difficulty and, per kind of task, which model of its list", () => {
  const lists = DecisionsPlugin.shortlists(pool, undefined, 0)

  expect(DecisionsPlugin.ask(lists, false).map((question) => question.name)).toContain("task")
  expect(DecisionsPlugin.ask(lists, true).map((question) => question.name)).toEqual([])
  expect(DecisionsPlugin.describeModel(pool[0]!)).toContain("per million tokens")
})

const base = (lists: DecisionsPlugin.Lists) => ({
  lists,
  pool,
  image: false,
  last: undefined,
  skipped: false,
  tight: never,
  picked: () => undefined,
})

test("Auto uses the decision model's pick from the list of the difficulty it was sure of", () => {
  const lists = DecisionsPlugin.shortlists(pool, undefined, 0)
  const second = lists.hard[1]?.key

  expect(DecisionsPlugin.choose({ ...base(lists), tier: "hard", picked: () => second })).toMatchObject({
    tier: "hard",
    reason: "sure",
    model: { key: second },
  })
  expect(DecisionsPlugin.choose({ ...base(lists), tier: "hard" })).toMatchObject({
    reason: "band",
    model: lists.hard[0],
  })
  expect(DecisionsPlugin.choose({ ...base(lists), tier: "quick", image: true }).model?.key).toBe("nano/vision")
})

test("when the difficulty is unsure, the chat stays on its last model, or starts on the first everyday one", () => {
  const lists = DecisionsPlugin.shortlists(pool, undefined, 0)

  expect(DecisionsPlugin.choose({ ...base(lists), tier: undefined, last: "nano/pro" })).toMatchObject({
    reason: "unsure",
    model: { key: "nano/pro" },
  })
  expect(DecisionsPlugin.choose({ ...base(lists), tier: undefined }).model).toEqual(lists.everyday[0])
  expect(DecisionsPlugin.choose({ ...base(lists), tier: undefined, skipped: true }).reason).toBe("skipped")
})

test("with the allowance nearly used, everyday work drops to the quick list but hard work does not", () => {
  const lists = DecisionsPlugin.shortlists(pool, undefined, 0)
  const tight = { ...base(lists), tight: () => true }

  expect(DecisionsPlugin.choose({ ...tight, tier: "everyday" })).toMatchObject({ tier: "quick", reason: "quota" })
  expect(DecisionsPlugin.choose({ ...tight, tier: "hard" }).tier).toBe("hard")
})

test("a single model Auto may use answers everything", () => {
  const one = pool.slice(0, 1)

  expect(
    DecisionsPlugin.choose({ ...base(DecisionsPlugin.shortlists(one, undefined, 0)), pool: one, tier: undefined }),
  ).toMatchObject({ reason: "only" })
})

test.each([
  [
    new Generate.ProviderRequestError({
      providerID: "openrouter",
      reason: "provider",
      message: "no credits",
      status: 402,
    }),
    "the decision model's account is out of funds",
  ],
  [
    new Generate.ProviderRequestError({ providerID: "openrouter", reason: "authentication", message: "bad key" }),
    "the decision model's key was rejected",
  ],
  [
    new Generate.ProviderRequestError({ providerID: "openrouter", reason: "rate_limit", message: "slow down" }),
    "the decision model is rate limited",
  ],
  [
    new Generate.ModelNotFoundError({ providerID: "openrouter", modelID: "jev", message: "missing" }),
    "the decision model openrouter/jev is not connected",
  ],
  [new Generate.UnavailableError({ message: "no decision client" }), "the decision model failed (no decision client)"],
])("a failed decision names why the layer was skipped", (error, reason) => {
  expect(DecisionsPlugin.skipReason(error)).toBe(reason)
})

test("a failed pick moves to the rest of its list, then the other lists, skipping what was tried", () => {
  const lists = DecisionsPlugin.shortlists(pool, undefined, 0)
  const first = lists.hard[0]!
  const next = DecisionsPlugin.fallback({ band: "hard", image: false, lists, pool, tried: new Set([first.key]) })

  expect(next?.key).toBe(lists.hard[1]?.key)
  expect(
    DecisionsPlugin.fallback({ band: "hard", image: false, lists, pool, tried: new Set(keys(pool)) }),
  ).toBeUndefined()
})

test("a prompt with images only moves to models that read them, and a refusing provider is left", () => {
  const mixed = build([
    info("a", 1, 2, { image: true }),
    info("b", 1, 2, { image: true, provider: "other" }),
    info("c", 1, 2),
  ])
  const lists = DecisionsPlugin.shortlists(mixed, undefined, 0)

  expect(
    DecisionsPlugin.fallback({ band: "image", image: true, lists, pool: mixed, tried: new Set(["nano/a"]) })?.key,
  ).toBe("other/b")
  expect(
    DecisionsPlugin.fallback({
      band: "everyday",
      image: false,
      lists,
      pool: mixed,
      tried: new Set(["nano/c"]),
      avoid: "nano",
    })?.key,
  ).toBe("other/b")
})

test("only errors another model could get past move the prompt", () => {
  expect(DecisionsPlugin.switchable({ type: "provider.rate-limit", message: "" })).toBe("model")
  expect(DecisionsPlugin.switchable({ type: "provider.quota", message: "" })).toBe("provider")
  expect(DecisionsPlugin.switchable({ type: "provider.invalid-request", message: "model_not_found" })).toBe("model")
  expect(DecisionsPlugin.switchable({ type: "provider.invalid-request", message: "messages too long" })).toBeUndefined()
  expect(
    DecisionsPlugin.switchable({
      type: "provider.invalid-request",
      message: "[400001] The request is invalid: the upstream model service rejected the request.",
    }),
  ).toBe("model")
  expect(DecisionsPlugin.switchable({ type: "provider.content-filter", message: "" })).toBeUndefined()
  expect(DecisionsPlugin.switchable({ type: "provider.transport", message: "" })).toBeUndefined()
})

test("refused recognizes a short reply declining the request", () => {
  expect(DecisionsPlugin.refused("I'm sorry, but I can't help with that.")).toBe(true)
  expect(DecisionsPlugin.refused("I can’t assist with creating that content.")).toBe(true)
  expect(DecisionsPlugin.refused("I must respectfully decline. This goes against my guidelines.")).toBe(true)
  expect(DecisionsPlugin.refused("That request violates the content policy, so I won't write it.")).toBe(true)
})

test("refused leaves answers alone, short or long", () => {
  expect(DecisionsPlugin.refused("Here is the script you asked for.")).toBe(false)
  expect(DecisionsPlugin.refused(undefined)).toBe(false)
  expect(DecisionsPlugin.refused("")).toBe(false)
  expect(
    DecisionsPlugin.refused(`I can't help with the last part, but here is the rest. ${"Details. ".repeat(200)}`),
  ).toBe(false)
})

test("reply reads the words answering the latest prompt, and none when the reply did work", () => {
  const text = (value: string) => ({ type: "text", text: value })
  const user = { type: "user", content: [text("first")] }
  const answered = { type: "assistant", content: [text("old answer")] }

  expect(
    DecisionsPlugin.reply([
      user,
      answered,
      { type: "user", content: [text("second")] },
      { type: "assistant", content: [text("I can't help with that.")] },
    ]),
  ).toBe("I can't help with that.")
  expect(
    DecisionsPlugin.reply([user, { type: "assistant", content: [{ type: "tool" }, text("done")] }]),
  ).toBeUndefined()
  expect(DecisionsPlugin.reply([user])).toBeUndefined()
})

test("hasImageContent finds an image a tool handed back, and nothing in text", () => {
  expect(DecisionsPlugin.hasImageContent([{ type: "text" }, { type: "file", mime: "image/png" }])).toBe(true)
  expect(DecisionsPlugin.hasImageContent([{ type: "file", mime: "application/pdf" }])).toBe(false)
  expect(DecisionsPlugin.hasImageContent("a screenshot was saved")).toBe(false)
  expect(DecisionsPlugin.hasImageContent(undefined)).toBe(false)
})

test("a used-up subscription allowance reported as a rate limit moves the prompt off the provider", () => {
  expect(
    DecisionsPlugin.switchable({
      type: "provider.rate-limit",
      message: 'Weekly included input token limit exceeded. Enable "Use balance" to continue.',
    }),
  ).toBe("provider")
  expect(DecisionsPlugin.switchable({ type: "provider.rate-limit", message: "Too many requests, slow down" })).toBe(
    "model",
  )
})

const backupPool = build([
  info("paid-pro", 2, 4, { provider: "router", reasons: true, context: 200_000 }),
  info("free-small", 0, 0, { provider: "router", context: 32_000, reasons: true }),
  info("free-flash", 0, 0, { provider: "zen", context: 200_000 }),
  info("free-ultra", 0, 0, { provider: "router", context: 200_000, reasons: true }),
  info("free-vision", 0, 0, { provider: "zen", context: 200_000, image: true }),
])

const pickBackup = (options: Partial<Parameters<typeof DecisionsPlugin.backup>[0]> = {}) =>
  DecisionsPlugin.backup({
    pool: backupPool,
    listed: [],
    free: true,
    tried: new Set(),
    image: false,
    context: 128_000,
    ...options,
  })?.key

test("a backup is the listed model first, then the strongest free model that holds the chat", () => {
  expect(pickBackup({ listed: ["router/paid-pro"] })).toBe("router/paid-pro")
  expect(pickBackup()).toBe("router/free-ultra")
  expect(pickBackup({ tried: new Set(["router/free-ultra"]) })).not.toBe("router/free-small")
  expect(pickBackup({ image: true })).toBe("zen/free-vision")
})

test("free backups can be turned off, leaving only the listed models", () => {
  expect(pickBackup({ free: false })).toBeUndefined()
  expect(pickBackup({ free: false, listed: ["router/paid-pro", "router/missing"] })).toBe("router/paid-pro")
})
