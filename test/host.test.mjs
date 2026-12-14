import assert from 'node:assert/strict'
import { SubscriptionLoginHost } from '../host/service.js'

function makeEnv() {
  const records = new Map()
  const flows = new Map()
  const auth = {
    describe(key) {
      const f = flows.get(key)
      return f === undefined ? undefined : { key, label: f.label, methods: f.methods, inFlight: false }
    },
    async begin({ key, method, interaction, signal }) {
      if (signal.aborted) return { status: 'cancelled' }
      const flow = flows.get(key)
      return await flow.run({ interaction, signal })
    },
  }
  const credentials = {
    async describeRecord(key) {
      return { configured: records.has(key), kind: records.get(key)?.kind, writable: true }
    },
    async modifyRecord(key, mutate) {
      const next = await mutate(records.get(key))
      if (next !== undefined) records.set(key, next)
      return records.get(key)
    },
    async deleteRecord(key) { records.delete(key) },
  }
  const ctx = { get: name => (name === 'authorization' ? auth : name === 'credentials' ? credentials : undefined), logger: { warn() {} } }
  return { ctx, records, flows, auth, credentials }
}

const waitFor = async (predicate, label) => {
  for (let i = 0; i < 200; i++) {
    if (await predicate()) return
    await new Promise(resolve => setTimeout(resolve, 5))
  }
  throw new Error('timed out waiting for ' + label)
}

const env = makeEnv()
env.flows.set('llm-pi-ai/anthropic', {
  label: 'Anthropic',
  methods: [{ id: 'oauth', label: 'Claude Pro/Max' }, { id: 'api-key', label: 'API key' }],
  async run({ interaction, signal }) {
    interaction.notify({ type: 'x', message: 'Complete login in your browser.', url: 'https://claude.ai/oauth/authorize?x=1' })
    const choice = await interaction.prompt({
      kind: 'select', message: 'Select Anthropic login method:',
      options: [{ id: 'browser', label: 'Browser login (default)' }, { id: 'copy_code', label: 'Copy code login (headless)' }],
    })
    assert.equal(choice, 'browser')
    if (signal.aborted) return { status: 'cancelled' }
    const code = await interaction.prompt({ kind: 'text', message: 'Paste the code', placeholder: 'code#state' })
    assert.equal(code, 'my code')
    env.records.set('llm-pi-ai/anthropic', { kind: 'grant', payload: { access: 'secret-access' } })
    return { status: 'authorized' }
  },
})

const env2 = makeEnv()
env2.flows.set('llm-pi-ai/openai-codex', {
  label: 'OpenAI Codex',
  methods: [{ id: 'oauth', label: 'ChatGPT Plus/Pro' }],
  async run({ interaction, signal }) {
    interaction.notify({ message: 'Enter this code on the verification page to finish signing in.', url: 'https://auth.openai.com/codex/device', code: 'ABCD-1234' })
    await new Promise((resolve) => { signal.addEventListener('abort', resolve, { once: true }) })
    return { status: 'cancelled' }
  },
})

const host = new SubscriptionLoginHost(env.ctx)

let status = await host.handle('status', { provider: 'anthropic' })
assert.equal(status.ok, true)
assert.equal(status.value.flow.label, 'Anthropic')
assert.equal(status.value.record.configured, false)
assert.equal(status.value.attempt, null)

const started = await host.handle('start', { provider: 'anthropic' })
assert.equal(started.ok, true)
assert.equal(started.value.attempt.active, true)

let snap
await waitFor(async () => {
  const r = await host.handle('status', { provider: 'anthropic' })
  snap = r.value
  return snap.attempt?.prompt?.kind === 'select'
}, 'select prompt')
assert.equal(snap.attempt.notices.length, 1)
assert.equal(snap.attempt.notices[0].url, 'https://claude.ai/oauth/authorize?x=1')
assert.equal(snap.record.configured, false)
assert.equal(JSON.stringify(snap).includes('secret-access'), false)

const again = await host.handle('start', { provider: 'anthropic' })
assert.equal(again.ok, false)
assert.equal(again.error.code, 'ALREADY_IN_FLIGHT')

const bad = await host.handle('answer', { provider: 'anthropic', promptId: snap.attempt.prompt.id, value: 'nope' })
assert.equal(bad.ok, false)
assert.equal(bad.error.code, 'INVALID_ANSWER')

const answered = await host.handle('answer', { provider: 'anthropic', promptId: snap.attempt.prompt.id, value: 'browser' })
assert.equal(answered.ok, true)
await waitFor(async () => {
  const r = await host.handle('status', { provider: 'anthropic' })
  snap = r.value
  return snap.attempt?.prompt?.kind === 'text'
}, 'text prompt')
assert.equal(snap.attempt.prompt.placeholder, 'code#state')

const stale = await host.handle('answer', { provider: 'anthropic', promptId: snap.attempt.prompt.id + 99, value: 'x' })
assert.equal(stale.ok, false)
assert.equal(stale.error.code, 'STALE_PROMPT')

const finalAnswer = await host.handle('answer', { provider: 'anthropic', promptId: snap.attempt.prompt.id, value: '  my code  ' })
assert.equal(finalAnswer.ok, true)
await waitFor(async () => {
  const r = await host.handle('status', { provider: 'anthropic' })
  snap = r.value
  return snap.record.configured === true && snap.attempt === null
}, 'authorized record')
assert.equal(snap.failure, null)
assert.equal(snap.attempt, null)

const out = await host.handle('signout', { provider: 'anthropic' })
assert.equal(out.ok, true)
assert.equal(out.value.record.configured, false)

const envHost = new SubscriptionLoginHost(env2.ctx)
const cancelStart = await envHost.handle('start', { provider: 'openai-codex' })
assert.equal(cancelStart.ok, true)
await waitFor(async () => {
  const r = await envHost.handle('status', { provider: 'openai-codex' })
  snap = r.value
  return snap.attempt?.notices?.length === 1
}, 'device code notice')
assert.equal(snap.attempt.notices[0].code, 'ABCD-1234')
assert.equal(snap.attempt.prompt, null)
const cancelled = await envHost.handle('cancel', { provider: 'openai-codex' })
assert.equal(cancelled.ok, true)
await waitFor(async () => {
  const r = await envHost.handle('status', { provider: 'openai-codex' })
  snap = r.value
  return snap.attempt === null
}, 'cancelled attempt')
assert.equal(snap.record.configured, false)

const unknown = await envHost.handle('status', { provider: 'nope' })
assert.equal(unknown.ok, false)
assert.equal(unknown.error.code, 'UNKNOWN_PROVIDER')
const noFlow = await envHost.handle('start', { provider: 'anthropic' })
assert.equal(noFlow.ok, false)
assert.equal(noFlow.error.code, 'NO_FLOW')

envHost.dispose()
host.dispose()
console.log('host state-machine test: OK')
