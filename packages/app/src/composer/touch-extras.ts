import { createContext, useContext, type Accessor, type JSX } from "solid-js"

/**
 * Fork feature: what a screen adds to the touch bar's add menu. On a phone the pills above the composer would cover
 * the conversation, so the session hides them there and offers them here instead. `count` says how many show now;
 * with none, the add button attaches files at once as before.
 */
export type ComposerTouchExtras = {
  count: Accessor<number>
  render: (close: () => void) => JSX.Element
}

export const ComposerTouchExtrasContext = createContext<ComposerTouchExtras>()

export function useComposerTouchExtras() {
  return useContext(ComposerTouchExtrasContext)
}
