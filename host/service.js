/**
 * Host half of the subscription sign-in plugin.
 *
 * The model routes themselves are ordinary `@deepseek-ai/dsh-llm-pi-ai`
 * catalog routes. This service only carries the conversation between the
 * Models settings card and the authorization flows those catalog routes
 * already register: it starts one attempt per provider, relays notices and
 * prompts to the card that asked, and returns a redacted snapshot for display.
 * Token material never crosses this boundary; pi-ai writes the grant straight
 * into the harness credential store at `llm-pi-ai/<provider id>`.
 */

/** The catalog providers this plugin offers a subscription sign-in for. */
export const PROVIDERS = Object.freeze(['anthropic', 'openai-codex'])

/** Credential scope pi-ai uses for the grants its logins produce. */
const RECORD_SCOPE = 'llm-pi-ai'

/** Authorization method each catalog provider ships for subscription sign-in. */
const OAUTH_METHOD = 'oauth'

/** Bound on the per-attempt notice log the card can read. */
const MAX_NOTICES = 20

/** Bound applied to messages relayed from a flow so one oversized error cannot flood a card. */
const MAX_MESSAGE_LENGTH = 4000

/** Plain carrier for failures that should reach the client with a stable code. */
class SubscriptionLoginError extends Error {
  constructor(code, message) {
    super(message)
    this.name = 'SubscriptionLoginError'
    this.code = code
  }
}

function messageOf(error) {
  const text = error instanceof Error ? error.message : String(error)
  return text.length > MAX_MESSAGE_LENGTH ? `${text.slice(0, MAX_MESSAGE_LENGTH)}…` : text
}

function isHttpUrl(value) {
  if (typeof value !== 'string') return false
  try {
    const url = new URL(value)
    return url.protocol === 'https:' || url.protocol === 'http:'
  } catch {
    return false
  }
}

/**
 * The plugin-owned state machine that transports one provider sign-in over
 * request/response RPC. `begin()` runs for as long as the human takes to finish
 * signing in, so the client observes its progress by polling snapshots; a
 * prompt is answered through a separate call while that attempt is running.
 */
export class SubscriptionLoginHost {
  /**
   * @param {import('@deepseek-ai/cordis').Context} ctx
   */
  constructor(ctx) {
    this.ctx = ctx
    /** @type {Map<string, object>} one current or last attempt per provider */
    this.attempts = new Map()
    this.sequence = 0
  }

  /** @returns {{ credentials: any, authorization: any }} */
  services() {
    let credentials
    let authorization
    try { credentials = this.ctx.get('credentials') } catch { credentials = undefined }
    try { authorization = this.ctx.get('authorization') } catch { authorization = undefined }
    return { credentials, authorization }
  }

  /**
   * @param {unknown} payload
   * @returns {string}
   */
  providerOf(payload) {
    const provider = payload !== null && typeof payload === 'object' ? payload.provider : undefined
    if (typeof provider !== 'string' || !PROVIDERS.includes(provider)) {
      throw new SubscriptionLoginError('UNKNOWN_PROVIDER', 'Unknown subscription provider')
    }
    return provider
  }

  /**
   * @param {string} provider
   * @returns {string} the `<scope>/<id>` credential record address pi-ai owns
   */
  recordKeyOf(provider) {
    return `${RECORD_SCOPE}/${provider}`
  }

  /**
   * The redacted view the Models card reads. It carries no credential value and
   * no prompt answer — only whether a record exists and how the attempt stands.
   * @param {string} provider
   */
  async snapshot(provider) {
    const { credentials, authorization } = this.services()
    const key = this.recordKeyOf(provider)
    let flow = null
    try {
      const entry = authorization === undefined ? undefined : authorization.describe(key)
      if (entry !== undefined) {
        flow = {
          label: entry.label,
          methods: entry.methods.map(method => ({ id: method.id, label: method.label })),
          inFlight: entry.inFlight,
        }
      }
    } catch (error) {
      this.ctx.logger?.warn?.('subscription-login: could not read the authorization flow', error)
    }
    let record = { configured: false, writable: false }
    if (credentials !== undefined) {
      const described = await credentials.describeRecord(key)
      record = {
        configured: described.configured === true,
        ...described.kind === undefined ? {} : { kind: described.kind },
        writable: described.writable === true,
      }
    }
    const attempt = this.attempts.get(provider)
    const active = attempt !== undefined && attempt.phase === 'active'
    return {
      provider,
      flow,
      record,
      attempt: active ? {
        active: true,
        startedAt: attempt.startedAt,
        notices: attempt.notices.map(notice => ({ ...notice })),
        prompt: attempt.prompt === null ? null : { ...attempt.prompt },
      } : null,
      failure: attempt !== undefined && attempt.phase === 'failed'
        ? { message: attempt.error, at: attempt.endedAt }
        : null,
    }
  }

  /**
   * Start one sign-in attempt. Returns as soon as the attempt is registered;
   * progress and prompts are observed through subsequent snapshots.
   * @param {unknown} payload
   */
  async start(payload) {
    const provider = this.providerOf(payload)
    const key = this.recordKeyOf(provider)
    const { credentials, authorization } = this.services()
    if (authorization === undefined) {
      throw new SubscriptionLoginError('AUTHORIZATION_UNAVAILABLE', 'The harness authorization service is not available')
    }
    if (credentials === undefined) {
      throw new SubscriptionLoginError('CREDENTIALS_UNAVAILABLE', 'The harness credential store is not available')
    }
    const entry = authorization.describe(key)
    if (entry === undefined) {
      throw new SubscriptionLoginError(
        'NO_FLOW',
        'No sign-in flow is registered for this provider. Make sure the pi-ai model adapter is enabled.')
    }
    if (!entry.methods.some(method => method.id === OAUTH_METHOD)) {
      throw new SubscriptionLoginError('NO_OAUTH', 'This provider offers no subscription sign-in method')
    }
    const current = this.attempts.get(provider)
    if (current !== undefined && current.phase === 'active') {
      throw new SubscriptionLoginError('ALREADY_IN_FLIGHT', 'A sign-in for this provider is already in progress')
    }

    const controller = new AbortController()
    const attempt = {
      phase: 'active',
      controller,
      notices: [],
      prompt: null,
      pending: null,
      error: null,
      startedAt: Date.now(),
      endedAt: null,
    }
    this.attempts.set(provider, attempt)
    // The flow keeps running after this call returns; its outcome is folded
    // into the attempt record the next snapshot reports.
    void this.run(provider, attempt, authorization, OAUTH_METHOD)
    return this.snapshot(provider)
  }

  /**
   * Drive one authorization attempt to its end, translating its interaction
   * callbacks into attempt state the card can poll.
   * @param {string} provider
   * @param {object} attempt
   * @param {any} authorization
   * @param {string} method
   */
  async run(provider, attempt, authorization, method) {
    const key = this.recordKeyOf(provider)
    /** @type {import('@deepseek-ai/dsh-authorization').AuthorizationInteraction} */
    const interaction = {
      notify: (notice) => {
        if (attempt.phase !== 'active') return
        attempt.notices.push({
          id: ++this.sequence,
          message: messageOf(notice.message),
          ...isHttpUrl(notice.url) ? { url: notice.url } : {},
          ...typeof notice.code === 'string' && notice.code.length > 0 ? { code: notice.code } : {},
        })
        if (attempt.notices.length > MAX_NOTICES) {
          attempt.notices.splice(0, attempt.notices.length - MAX_NOTICES)
        }
      },
      prompt: (prompt) => this.ask(attempt, prompt),
    }
    try {
      const outcome = await authorization.begin({
        key,
        method,
        interaction,
        signal: attempt.controller.signal,
      })
      attempt.phase = outcome.status === 'authorized' ? 'authorized' : 'cancelled'
    } catch (error) {
      attempt.phase = 'failed'
      attempt.error = messageOf(error)
      this.ctx.logger?.warn?.('subscription-login: sign-in attempt failed for %s', provider)
      try { this.ctx.logger?.warn?.(error) } catch { /* logging must not change the outcome */ }
    } finally {
      attempt.endedAt = Date.now()
      this.settlePrompt(attempt, new SubscriptionLoginError('ATTEMPT_ENDED', 'The sign-in attempt has ended'))
      attempt.prompt = null
    }
  }

  /**
   * Present one flow prompt to the card and wait for its answer.
   * @param {object} attempt
   * @param {any} prompt
   * @returns {Promise<string>}
   */
  ask(attempt, prompt) {
    return new Promise((resolve, reject) => {
      if (attempt.phase !== 'active') {
        reject(new SubscriptionLoginError('ATTEMPT_ENDED', 'The sign-in attempt has ended'))
        return
      }
      const id = ++this.sequence
      const pending = { id, resolve, reject, cleanup: null }
      attempt.pending = pending
      attempt.prompt = {
        id,
        kind: prompt.kind,
        message: messageOf(prompt.message),
        ...typeof prompt.placeholder === 'string' ? { placeholder: prompt.placeholder } : {},
        ...prompt.kind === 'select' ? {
          options: prompt.options.map(option => ({
            id: option.id,
            label: option.label,
            ...typeof option.description === 'string' ? { description: option.description } : {},
          })),
        } : {},
      }
      const signal = prompt.signal
      if (signal !== undefined) {
        const withdraw = () => {
          if (attempt.pending === pending) {
            attempt.pending = null
            attempt.prompt = null
          }
          const error = new Error('The prompt was withdrawn')
          error.name = 'AbortError'
          reject(error)
        }
        if (signal.aborted) withdraw()
        else {
          signal.addEventListener('abort', withdraw, { once: true })
          pending.cleanup = () => { signal.removeEventListener('abort', withdraw) }
        }
      }
    })
  }

  /**
   * Release a pending prompt without leaving the flow waiting forever.
   * @param {object} attempt
   * @param {Error} error
   */
  settlePrompt(attempt, error) {
    const pending = attempt.pending
    if (pending === undefined || pending === null) return
    attempt.pending = null
    pending.cleanup?.()
    pending.reject(error)
  }

  /**
   * Answer the prompt currently shown for a provider.
   * @param {unknown} payload
   */
  async answer(payload) {
    if (payload === null || typeof payload !== 'object') {
      throw new SubscriptionLoginError('INVALID_ANSWER', 'The answer must be text')
    }
    const provider = this.providerOf(payload)
    const attempt = this.attempts.get(provider)
    if (attempt === undefined || attempt.phase !== 'active') {
      throw new SubscriptionLoginError('NO_ATTEMPT', 'There is no sign-in attempt to answer')
    }
    const pending = attempt.pending
    const prompt = attempt.prompt
    if (pending === null || prompt === null) {
      throw new SubscriptionLoginError('NO_PROMPT', 'The sign-in flow is not waiting for an answer')
    }
    if (payload.promptId !== undefined && payload.promptId !== prompt.id) {
      throw new SubscriptionLoginError('STALE_PROMPT', 'That question is no longer the active one')
    }
    if (typeof payload.value !== 'string') {
      throw new SubscriptionLoginError('INVALID_ANSWER', 'The answer must be text')
    }
    const value = payload.value.trim()
    if (value.length === 0 || value.length > MAX_MESSAGE_LENGTH) {
      throw new SubscriptionLoginError('INVALID_ANSWER', 'Enter a non-empty answer')
    }
    if (prompt.kind === 'select' && !prompt.options.some(option => option.id === value)) {
      throw new SubscriptionLoginError('INVALID_ANSWER', 'Choose one of the offered options')
    }
    attempt.pending = null
    attempt.prompt = null
    pending.cleanup?.()
    pending.resolve(value)
    return this.snapshot(provider)
  }

  /**
   * Withdraw the running attempt for a provider, if any.
   * @param {unknown} payload
   */
  async cancel(payload) {
    const provider = this.providerOf(payload)
    const attempt = this.attempts.get(provider)
    if (attempt !== undefined && attempt.phase === 'active') {
      attempt.controller.abort()
      this.settlePrompt(attempt, new SubscriptionLoginError('CANCELLED', 'Sign-in was cancelled'))
    }
    return this.snapshot(provider)
  }

  /**
   * Delete the stored subscription grant for a provider without contacting
   * the issuer, and forget the attempt record so the card returns to its
   * signed-out state.
   * @param {unknown} payload
   */
  async signOut(payload) {
    const provider = this.providerOf(payload)
    const key = this.recordKeyOf(provider)
    const { credentials } = this.services()
    if (credentials === undefined) {
      throw new SubscriptionLoginError('CREDENTIALS_UNAVAILABLE', 'The harness credential store is not available')
    }
    const attempt = this.attempts.get(provider)
    if (attempt !== undefined && attempt.phase === 'active') {
      attempt.controller.abort()
      this.settlePrompt(attempt, new SubscriptionLoginError('CANCELLED', 'Sign-in was cancelled'))
    }
    await credentials.deleteRecord(key)
    this.attempts.delete(provider)
    return this.snapshot(provider)
  }

  /**
   * Run one RPC operation and convert thrown failures to the connection's
   * `{ ok, value | error }` result envelope.
   * @param {string} endpoint
   * @param {unknown} payload
   */
  async handle(endpoint, payload) {
    try {
      switch (endpoint) {
        case 'status':
          return { ok: true, value: await this.snapshot(this.providerOf(payload)) }
        case 'start':
          return { ok: true, value: await this.start(payload) }
        case 'answer':
          return { ok: true, value: await this.answer(payload) }
        case 'cancel':
          return { ok: true, value: await this.cancel(payload) }
        case 'signout':
          return { ok: true, value: await this.signOut(payload) }
        default:
          throw new SubscriptionLoginError('UNKNOWN_ENDPOINT', `Unknown subscription-login endpoint "${String(endpoint)}"`)
      }
    } catch (error) {
      const code = error instanceof SubscriptionLoginError ? error.code : 'SUBSCRIPTION_LOGIN_FAILED'
      return { ok: false, error: { code, message: messageOf(error), details: {} } }
    }
  }

  /** Abort every in-flight authorization when the plugin is disposed. */
  dispose() {
    for (const attempt of this.attempts.values()) {
      if (attempt.phase === 'active') {
        attempt.controller.abort()
        this.settlePrompt(attempt, new SubscriptionLoginError('DISPOSED', 'The plugin was reloaded'))
      }
    }
    this.attempts.clear()
  }
}
