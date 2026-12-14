/**
 * Host half of the subscription sign-in bundle.
 *
 * It exposes one authenticated, transport-neutral RPC channel
 * (`/api/subscription-login`) over the shared Connection service. The Models
 * settings page's client half is its only caller. The two provider routes the
 * bundle inserts (`anthropic` and `openai-codex`) do the actual model traffic
 * through the shipped pi-ai adapter.
 */
import { SubscriptionLoginHost } from './host/service.js'

/** Connection provides the authenticated, transport-neutral RPC channel. */
export const inject = ['connection']

/**
 * @param {import('@deepseek-ai/cordis').Context} ctx
 */
export function apply(ctx) {
  const host = new SubscriptionLoginHost(ctx)

  ctx.effect(() => {
    const dispose = ctx.connection.fetch.register({
      path: '/api/subscription-login',
      methods: ['POST'],
      requestBody: 'buffered',
      async fetch(request) {
        let body
        try {
          body = await request.json()
        } catch {
          return new Response('subscription-login: body must be JSON', { status: 400 })
        }
        if (
          body === null
          || typeof body !== 'object'
          || body.type !== 'client-request'
          || typeof body.rpcId !== 'string'
          || body.method !== 'subscription-login'
        ) {
          return new Response('subscription-login: invalid client-request envelope', { status: 400 })
        }
        const call = body.payload
        const endpoint = call !== null && typeof call === 'object' && typeof call.endpoint === 'string' ? call.endpoint : ''
        const payload = call !== null && typeof call === 'object' ? call.payload : undefined
        const result = await host.handle(endpoint, payload)
        return Response.json({ type: 'server-response', rpcId: body.rpcId, result })
      },
    })
    return () => {
      Promise.resolve()
        .then(() => dispose())
        .catch((error) => console.warn('subscription-login: RPC route disposal failed', error))
    }
  }, 'subscription-login: rpc route')

  ctx.effect(() => () => { host.dispose() }, 'subscription-login: attempts')
}
