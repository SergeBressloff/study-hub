import Anthropic from '@anthropic-ai/sdk'
import type { ModelOption } from '@shared/models'

// Claude, through the official Anthropic SDK. The API key is passed in by the caller,
// straight from `readSecret`, and never stored here.

const client = (apiKey: string): Anthropic =>
  new Anthropic({ apiKey, maxRetries: 1, timeout: 20_000 })

/** The models this key can use, newest first. Throws if the key doesn't work. */
export async function listClaudeModels(apiKey: string): Promise<ModelOption[]> {
  const models: ModelOption[] = []
  for await (const m of client(apiKey).models.list()) {
    models.push({ id: m.id, label: m.display_name })
  }
  return models
}

/** A sentence for the Settings page that says why a key check failed. */
export function describeKeyError(err: unknown): string {
  if (err instanceof Anthropic.AuthenticationError) {
    return 'Anthropic didn’t accept this key. Check that it was copied in full.'
  }
  if (err instanceof Anthropic.PermissionDeniedError) {
    return 'This key isn’t allowed to use the API. Check its workspace in the Anthropic Console.'
  }
  if (err instanceof Anthropic.RateLimitError) {
    return 'Anthropic is rate-limiting this key. Try again in a minute.'
  }
  if (err instanceof Anthropic.APIConnectionError) {
    return 'Couldn’t reach Anthropic. Check your internet connection.'
  }
  if (err instanceof Anthropic.APIError) {
    return `Anthropic returned an error (${err.status ?? 'no status'}). Try again later.`
  }
  return err instanceof Error ? err.message : String(err)
}
