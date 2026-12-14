/**
 * Browser half of the subscription sign-in plugin.
 *
 * One keyed occupant of the Models page's `settings.models.provider-card` seat
 * (`llm-pi-ai`): it renders a sign-in panel on the Claude and Codex provider
 * cards and nothing on any other pi-ai card. Sign-in state and the
 * authorization conversation live in the Host; this half only renders the
 * redacted snapshot and answers its prompts.
 */
import React from 'react'

const h = React.createElement
const Fragment = React.Fragment

const NS = 'subscription-login'
const SUPPORTED = new Set(['anthropic', 'openai-codex'])
const POLL_MS = 600
const RETRY_POLL_MS = 1500

const en = {
  panelTitle: 'Claude and Codex subscription sign-in',
  claudeDescription: 'Connect your Claude Pro or Max subscription. No API key is needed.',
  codexDescription: 'Connect your ChatGPT Plus or Pro subscription for Codex models. No API key is needed.',
  signInClaude: 'Sign in with Claude',
  signInCodex: 'Sign in with ChatGPT',
  starting: 'Starting sign-in…',
  signedIn: 'Signed in with your subscription',
  signedInBadge: 'Connected',
  signedInHint: 'Models from this provider are available in the model picker. The credential refreshes automatically.',
  signOut: 'Sign out',
  signingOut: 'Signing out…',
  signOutHint: 'Signing out removes the saved credential from this device only. It does not cancel your subscription.',
  cancel: 'Cancel sign-in',
  cancelling: 'Cancelling…',
  openLoginPage: 'Open sign-in page',
  verificationCode: 'Verification code',
  submit: 'Continue',
  submitting: 'Checking…',
  loadFailed: 'Could not read sign-in status: {message}',
  actionFailed: 'Could not complete that action: {message}',
  flowUnavailable: 'The subscription sign-in flow is unavailable.',
  flowHint: 'Make sure the model provider plugin is enabled, then reopen Settings → Models.',
  lastFailed: 'Sign-in did not complete: {message}',
  fieldCodeLabel: 'Authorization code or redirect address',
  placeholderExample: 'e.g. {value}',
  copy: 'Copy',
  copied: 'Copied',
  copyFailed: 'Copy failed — select the code and copy it manually.',
  sharedHint: "Sign-in happens on the provider's own page. Your password is never shared with DeepSeek Harness.",
  flowSelectAnthropic: 'Choose how to sign in with Claude',
  flowSelectCodex: 'Choose how to sign in with ChatGPT (Codex)',
  flowBrowserLogin: 'Continue in browser (recommended)',
  flowCopyCodeLogin: 'Paste a code manually',
  flowDeviceCodeLogin: 'Use a device code',
  flowPasteCode: 'Finish in your browser, or paste the authorization code / redirect address here.',
  flowAnthropicInstructions: 'Finish signing in on the Claude page. If the browser is on another device, paste the final redirect address here.',
  flowCodexInstructions: 'Complete sign-in in the browser window that opens.',
  flowAnthropicCopyInstructions: 'Finish signing in on the Claude page, then copy the code it shows and paste it here.',
  flowAnthropicPasteCode: 'Paste the code Claude shows after you sign in',
  flowExchanging: 'Completing sign-in…',
  flowDeviceCodeMessage: 'Enter this code on the verification page to finish signing in.',
  flowOpenPage: 'Open this page to continue signing in.',
  flowSigningIn: 'Signing in…',
}

const zh = {
  panelTitle: 'Claude 与 Codex 订阅制登录',
  claudeDescription: '连接你的 Claude Pro 或 Max 订阅方案，无需 API 密钥。',
  codexDescription: '连接你的 ChatGPT Plus 或 Pro 订阅方案以使用 Codex 模型，无需 API 密钥。',
  signInClaude: '使用 Claude 登录',
  signInCodex: '使用 ChatGPT 登录',
  starting: '正在开始登录…',
  signedIn: '已使用订阅方案登录',
  signedInBadge: '已连接',
  signedInHint: '此供应商的模型已可在模型选择器中使用，凭据会自动刷新。',
  signOut: '退出登录',
  signingOut: '正在退出…',
  signOutHint: '退出登录只会移除此设备上保存的凭据，不会取消你的订阅方案。',
  cancel: '取消登录',
  cancelling: '正在取消…',
  openLoginPage: '打开登录页面',
  verificationCode: '验证码',
  submit: '继续',
  submitting: '正在确认…',
  loadFailed: '无法读取登录状态：{message}',
  actionFailed: '无法完成此操作：{message}',
  flowUnavailable: '当前无法使用订阅制登录流程。',
  flowHint: '请确认已启用模型供应商插件，然后重新打开“设置 → 模型”。',
  lastFailed: '登录未完成：{message}',
  fieldCodeLabel: '授权码或重定向网址',
  placeholderExample: '例如：{value}',
  copy: '复制',
  copied: '已复制',
  copyFailed: '复制失败，请选取验证码手动复制。',
  sharedHint: '登录会在供应商自己的页面进行，密码不会分享给 DeepSeek Harness。',
  flowSelectAnthropic: '选择 Claude 的登录方式',
  flowSelectCodex: '选择 ChatGPT（Codex）的登录方式',
  flowBrowserLogin: '在浏览器中继续（推荐）',
  flowCopyCodeLogin: '改为手动粘贴授权码',
  flowDeviceCodeLogin: '使用设备验证码',
  flowPasteCode: '请在浏览器完成登录，或在此粘贴授权码／重定向网址。',
  flowAnthropicInstructions: '请在 Claude 页面完成登录。若浏览器在其他设备上，请在此粘贴最终的重定向网址。',
  flowCodexInstructions: '请在打开的浏览器窗口中完成登录。',
  flowAnthropicCopyInstructions: '请在 Claude 页面完成登录，然后复制页面显示的授权码并粘贴到这里。',
  flowAnthropicPasteCode: '请粘贴登录 Claude 后显示的授权码',
  flowExchanging: '正在完成登录…',
  flowDeviceCodeMessage: '请在验证页面输入这组验证码以完成登录。',
  flowOpenPage: '打开此页面以继续登录。',
  flowSigningIn: '正在登录…',
}

const zhTW = {
  panelTitle: 'Claude 與 Codex 訂閱制登入',
  claudeDescription: '連結你的 Claude Pro 或 Max 訂閱方案，無需 API 金鑰。',
  codexDescription: '連結你的 ChatGPT Plus 或 Pro 訂閱方案以使用 Codex 模型，無需 API 金鑰。',
  signInClaude: '使用 Claude 登入',
  signInCodex: '使用 ChatGPT 登入',
  starting: '正在開始登入…',
  signedIn: '已使用訂閱方案登入',
  signedInBadge: '已連結',
  signedInHint: '此供應商的模型已可在模型選擇器中使用，憑證會自動更新。',
  signOut: '登出',
  signingOut: '正在登出…',
  signOutHint: '登出只會移除本機儲存的憑證，不會取消你的訂閱方案。',
  cancel: '取消登入',
  cancelling: '正在取消…',
  openLoginPage: '開啟登入頁面',
  verificationCode: '驗證碼',
  submit: '繼續',
  submitting: '正在確認…',
  loadFailed: '無法讀取登入狀態：{message}',
  actionFailed: '無法完成此操作：{message}',
  flowUnavailable: '目前無法使用訂閱制登入流程。',
  flowHint: '請確認已啟用模型供應商外掛，然後重新開啟「設定 → 模型」。',
  lastFailed: '登入未完成：{message}',
  fieldCodeLabel: '授權碼或重新導向網址',
  placeholderExample: '例如：{value}',
  copy: '複製',
  copied: '已複製',
  copyFailed: '複製失敗，請選取驗證碼後手動複製。',
  sharedHint: '登入會在供應商自己的頁面進行，密碼不會分享給 DeepSeek Harness。',
  flowSelectAnthropic: '選擇 Claude 的登入方式',
  flowSelectCodex: '選擇 ChatGPT（Codex）的登入方式',
  flowBrowserLogin: '在瀏覽器中繼續（建議）',
  flowCopyCodeLogin: '改為手動貼上授權碼',
  flowDeviceCodeLogin: '使用裝置驗證碼',
  flowPasteCode: '請在瀏覽器完成登入，或在此貼上授權碼／重新導向網址。',
  flowAnthropicInstructions: '請在 Claude 頁面完成登入。若瀏覽器在其他裝置上，請在此貼上最後的重新導向網址。',
  flowCodexInstructions: '請在開啟的瀏覽器視窗中完成登入。',
  flowAnthropicCopyInstructions: '請在 Claude 頁面完成登入，然後複製頁面顯示的授權碼並貼到這裡。',
  flowAnthropicPasteCode: '請貼上登入 Claude 後顯示的授權碼',
  flowExchanging: '正在完成登入…',
  flowDeviceCodeMessage: '請在驗證頁面輸入這組驗證碼以完成登入。',
  flowOpenPage: '開啟此頁面以繼續登入。',
  flowSigningIn: '正在登入…',
}

/**
 * pi-ai owns the wording of its flow prompts and notices. Known messages get
 * the page's own translation; anything a future pi-ai adds still shows its
 * original text instead of a raw key.
 */
const FLOW_MESSAGES = {
  'Select Anthropic login method:': ['flowSelectAnthropic'],
  'Select OpenAI Codex login method:': ['flowSelectCodex'],
  'Browser login (default)': ['flowBrowserLogin'],
  'Copy code login (headless)': ['flowCopyCodeLogin'],
  'Device code login (headless)': ['flowDeviceCodeLogin'],
  'Complete login in your browser, or paste the authorization code / redirect URL here:': ['flowPasteCode'],
  'Complete login in your browser. If the browser is on another machine, paste the final redirect URL here.': ['flowAnthropicInstructions'],
  'A browser window should open. Complete login to finish.': ['flowCodexInstructions'],
  'Complete login in your browser, then copy the code Anthropic shows and paste it here.': ['flowAnthropicCopyInstructions'],
  'Paste the code Anthropic shows after you sign in:': ['flowAnthropicPasteCode'],
  'Exchanging authorization code for tokens...': ['flowExchanging'],
  'Enter this code on the verification page to finish signing in.': ['flowDeviceCodeMessage'],
  'Open this page to continue signing in.': ['flowOpenPage'],
  'Signing in…': ['flowSigningIn'],
}

function localizeFlow(t, message) {
  const hit = FLOW_MESSAGES[message]
  if (hit === undefined) return message
  return t(hit[0])
}

/**
 * A text prompt follows its notice, which already carries the full
 * instruction. Show only a short field label for the known code prompts
 * instead of repeating the sentence; an unknown prompt keeps its own wording.
 */
const CODE_PROMPT_MESSAGES = new Set([
  'Complete login in your browser, or paste the authorization code / redirect URL here:',
  'Paste the code Anthropic shows after you sign in:',
])

function promptLabel(t, prompt) {
  if (prompt.kind !== 'select' && CODE_PROMPT_MESSAGES.has(prompt.message)) return t('fieldCodeLabel')
  return localizeFlow(t, prompt.message)
}

/** A code's Copy control, kept beside the code it copies. */
function CopyCodeButton({ t, code }) {
  const [state, setState] = React.useState('idle')
  const timer = React.useRef(null)
  React.useEffect(() => () => {
    if (timer.current !== null) clearTimeout(timer.current)
  }, [])
  const copy = async () => {
    if (timer.current !== null) clearTimeout(timer.current)
    try {
      await navigator.clipboard.writeText(code)
      setState('copied')
    } catch {
      setState('failed')
    }
    timer.current = setTimeout(() => { setState('idle') }, 1800)
  }
  return (
    <>
      <button type="button" className="dsh-sub-login__btn dsh-sub-login__copy" onClick={() => { void copy() }}>
        {state === 'copied' ? t('copied') : t('copy')}
      </button>
      {state === 'failed' ? <span className="dsh-sub-login__hint" role="alert">{t('copyFailed')}</span> : null}
    </>
  )
}

function errorMessage(error) {
  return error instanceof Error ? error.message : String(error)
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

function createRpc(ctx) {
  return async function rpc(endpoint, payload) {
    let connection
    try { connection = ctx.connection } catch { connection = undefined }
    if (connection === undefined || connection === null) {
      try { connection = ctx.get('connection') } catch { connection = undefined }
    }
    if (connection === undefined || connection === null || !connection.rpc || typeof connection.rpc.call !== 'function') {
      throw new Error('The connection service is unavailable')
    }
    const result = await connection.rpc.call('/api', 'subscription-login', { endpoint, payload })
    if (result === null || result === undefined || result.ok !== true) {
      const message = result && result.error && typeof result.error.message === 'string'
        ? result.error.message
        : 'Subscription sign-in request failed'
      const failure = new Error(message)
      if (result && result.error) failure.code = result.error.code
      throw failure
    }
    return result.value
  }
}

const CSS = `
.dsh-sub-login{display:flex;flex-direction:column;gap:8px;font-size:12.5px;line-height:18px;color:var(--dsw-alias-label-primary);}
.dsh-sub-login__head{display:flex;flex-wrap:wrap;align-items:flex-start;justify-content:space-between;gap:6px 12px;}
.dsh-sub-login__desc{margin:0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary);max-width:60ch;}
.dsh-sub-login__badge{flex:none;padding:1px 8px;border:.5px solid color-mix(in srgb,var(--dsw-alias-state-success-primary) 45%,transparent);border-radius:999px;color:var(--dsw-alias-label-primary);font-size:11px;line-height:18px;font-weight:500;}
.dsh-sub-login__row{display:flex;flex-wrap:wrap;align-items:center;gap:8px;}
.dsh-sub-login__dot{width:7px;height:7px;border-radius:50%;background:var(--dsw-alias-state-success-primary);flex:none;}
.dsh-sub-login__actions{display:flex;flex-wrap:wrap;gap:8px;}
.dsh-sub-login button{font:inherit;cursor:pointer;}
.dsh-sub-login__btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:30px;padding:0 12px;border:.5px solid var(--dsw-alias-border-l2);border-radius:8px;background:transparent;color:var(--dsw-alias-label-primary);font-size:12.5px;line-height:18px;}
.dsh-sub-login__btn:hover:not(:disabled){background:var(--dsw-alias-bg-layer-2);}
.dsh-sub-login__btn:disabled{opacity:.5;cursor:default;}
.dsh-sub-login__btn--primary{border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-brand-primary);font-weight:500;}
.dsh-sub-login__btn--quiet{border-color:transparent;color:var(--dsw-alias-label-secondary);}
.dsh-sub-login__btn--quiet:hover:not(:disabled){color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-2);}
.dsh-sub-login button:focus-visible,.dsh-sub-login input:focus-visible,.dsh-sub-login a:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px;}
.dsh-sub-login__hint{margin:0;font-size:11.5px;line-height:17px;color:var(--dsw-alias-label-secondary);}
.dsh-sub-login__error{margin:0;font-size:12px;line-height:18px;color:var(--dsw-alias-state-error-primary);overflow-wrap:anywhere;}
.dsh-sub-login__notices{display:flex;flex-direction:column;gap:6px;}
.dsh-sub-login__notice{display:flex;flex-direction:column;gap:4px;}
.dsh-sub-login__noticeText{margin:0;font-size:12px;line-height:18px;}
.dsh-sub-login__link{color:var(--dsw-alias-brand-primary);text-decoration:underline;font-size:12px;line-height:18px;width:fit-content;overflow-wrap:anywhere;}
.dsh-sub-login__codeRow{display:flex;flex-wrap:wrap;align-items:center;gap:8px;}
.dsh-sub-login__code{padding:1px 6px;border:.5px solid var(--dsw-alias-border-l2);border-radius:5px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;line-height:18px;letter-spacing:.04em;}
.dsh-sub-login__field{display:flex;flex-direction:column;gap:5px;}
.dsh-sub-login__fieldset{border:0;margin:0;padding:0;min-inline-size:0;}
.dsh-sub-login__copy{min-height:24px;padding:0 8px;font-size:11.5px;line-height:18px;}
.dsh-sub-login__label{font-size:12px;line-height:18px;}
.dsh-sub-login__input{box-sizing:border-box;width:100%;min-height:32px;padding:5px 9px;border:.5px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:12.5px;line-height:20px;}
.dsh-sub-login__input::placeholder{color:var(--dsw-alias-label-secondary);}
.dsh-sub-login__options{display:flex;flex-direction:column;align-items:stretch;gap:6px;}
.dsh-sub-login__option{display:flex;flex-direction:column;align-items:flex-start;gap:1px;text-align:left;padding:7px 10px;}
.dsh-sub-login__optionDesc{font-size:11.5px;line-height:17px;color:var(--dsw-alias-label-secondary);}
@media (prefers-reduced-motion:no-preference){.dsh-sub-login__btn{transition:background-color .12s ease,border-color .12s ease;}}
`

/**
 * The slot occupant. Hooks live in the panel below, so a non-subscription
 * pi-ai card renders nothing without changing this component's hook order.
 */
function SubscriptionCard(props) {
  const provider = props.provider
  if (provider === undefined || provider === null || !SUPPORTED.has(provider.provider)) return null
  return <SubscriptionPanel {...props} />
}

function SubscriptionPanel(props) {
  const { t, provider, rpc } = props
  const providerId = provider.provider
  const isClaude = providerId === 'anthropic'

  const [snapshot, setSnapshot] = React.useState(null)
  const [loadError, setLoadError] = React.useState(null)
  const [actionError, setActionError] = React.useState(null)
  const [busy, setBusy] = React.useState(null)
  const [draft, setDraft] = React.useState('')
  const sectionRef = React.useRef(null)

  React.useEffect(() => {
    let live = true
    void (async () => {
      try {
        const next = await rpc('status', { provider: providerId })
        if (live) { setSnapshot(next); setLoadError(null) }
      } catch (error) {
        if (live) setLoadError(errorMessage(error))
      }
    })()
    return () => { live = false }
  }, [rpc, providerId])

  const active = snapshot !== null && snapshot.attempt !== null && snapshot.attempt.active === true
  React.useEffect(() => {
    if (!active) return undefined
    let live = true
    let timer
    const poll = async () => {
      try {
        const next = await rpc('status', { provider: providerId })
        if (!live) return
        setSnapshot(next)
        setLoadError(null)
        if (next !== null && next.attempt !== null && next.attempt.active === true) timer = setTimeout(poll, POLL_MS)
      } catch (error) {
        if (!live) return
        setLoadError(errorMessage(error))
        timer = setTimeout(poll, RETRY_POLL_MS)
      }
    }
    timer = setTimeout(poll, POLL_MS)
    return () => { live = false; clearTimeout(timer) }
  }, [active, rpc, providerId])

  const prompt = snapshot !== null && snapshot.attempt !== null ? snapshot.attempt.prompt : null
  const promptId = prompt === null ? null : prompt.id
  React.useEffect(() => { setDraft('') }, [promptId])
  // A new question follows an answer whose button has just unmounted: put
  // focus on the question's first control so keyboard users are not dropped
  // at the top of the page.
  React.useEffect(() => {
    if (promptId === null || sectionRef.current === null) return
    const control = sectionRef.current.querySelector('input, .dsh-sub-login__option')
    if (control !== null) control.focus()
  }, [promptId])

  const act = async (name, endpoint, extra) => {
    if (busy !== null) return
    setBusy(name)
    setActionError(null)
    try {
      const next = await rpc(endpoint, { provider: providerId, ...(extra ?? {}) })
      setSnapshot(next)
      setLoadError(null)
    } catch (error) {
      setActionError(errorMessage(error))
    } finally {
      setBusy(null)
    }
  }

  const description = isClaude ? t('claudeDescription') : t('codexDescription')
  const signInLabel = isClaude ? t('signInClaude') : t('signInCodex')
  const flow = snapshot === null ? null : snapshot.flow
  const record = snapshot === null ? null : snapshot.record
  const signedIn = record !== null && record.configured === true
  const attempt = snapshot === null ? null : snapshot.attempt
  const failure = snapshot === null ? null : snapshot.failure

  return (
    <section className="dsh-sub-login" aria-label={t('panelTitle')} ref={sectionRef}>
      <style>{CSS}</style>
      <div className="dsh-sub-login__head">
        <p className="dsh-sub-login__desc">{description}</p>
        {signedIn ? <span className="dsh-sub-login__badge">{t('signedInBadge')}</span> : null}
      </div>

      {loadError !== null
        ? <p className="dsh-sub-login__error" role="alert">{t('loadFailed', { message: loadError })}</p>
        : null}

      {snapshot !== null && flow === null
        ? (
          <div>
            <p className="dsh-sub-login__error">{t('flowUnavailable')}</p>
            <p className="dsh-sub-login__hint">{t('flowHint')}</p>
          </div>
        )
        : null}

      {flow !== null && signedIn
        ? (
          <div>
            <div className="dsh-sub-login__row">
              <span className="dsh-sub-login__dot" aria-hidden="true" />
              <span role="status">{t('signedIn')}</span>
              <button
                type="button"
                className="dsh-sub-login__btn dsh-sub-login__btn--quiet"
                disabled={busy !== null || record.writable !== true}
                onClick={() => { void act('signout', 'signout') }}
              >
                {busy === 'signout' ? t('signingOut') : t('signOut')}
              </button>
            </div>
            <p className="dsh-sub-login__hint">{t('signedInHint')}</p>
            <p className="dsh-sub-login__hint">{t('signOutHint')}</p>
          </div>
        )
        : null}

      {flow !== null && !signedIn && attempt !== null && attempt.active === true
        ? (
          <div className="dsh-sub-login__notices" aria-live="polite">
            {attempt.notices.length > 0
              ? (
                <>
                  {attempt.notices.map(notice => (
                    <div key={notice.id} className="dsh-sub-login__notice">
                      <p className="dsh-sub-login__noticeText">{localizeFlow(t, notice.message)}</p>
                      {typeof notice.code === 'string'
                        ? (
                          <div className="dsh-sub-login__codeRow">
                            <span className="dsh-sub-login__hint">{t('verificationCode')}</span>
                            <code className="dsh-sub-login__code">{notice.code}</code>
                            <CopyCodeButton t={t} code={notice.code} />
                          </div>
                        )
                        : null}
                      {isHttpUrl(notice.url)
                        ? (
                          <a className="dsh-sub-login__link" href={notice.url} target="_blank" rel="noopener noreferrer">
                            {t('openLoginPage')}
                          </a>
                        )
                        : null}
                    </div>
                  ))}
                </>
              )
              : null}

            {attempt.prompt !== null && attempt.prompt.kind === 'select'
              ? (
                <fieldset className="dsh-sub-login__field dsh-sub-login__fieldset">
                  <legend className="dsh-sub-login__label">{localizeFlow(t, attempt.prompt.message)}</legend>
                  <div className="dsh-sub-login__options">
                    {attempt.prompt.options.map(option => (
                      <button
                        key={option.id}
                        type="button"
                        className="dsh-sub-login__btn dsh-sub-login__option"
                        disabled={busy !== null}
                        onClick={() => { void act('answer', 'answer', { promptId: attempt.prompt.id, value: option.id }) }}
                      >
                        <span>{localizeFlow(t, option.label)}</span>
                        {typeof option.description === 'string' && option.description.length > 0
                          ? <span className="dsh-sub-login__optionDesc">{option.description}</span>
                          : null}
                      </button>
                    ))}
                  </div>
                </fieldset>
              )
              : null}

            {attempt.prompt !== null && attempt.prompt.kind !== 'select'
              ? (
                <form
                  className="dsh-sub-login__field"
                  onSubmit={(event) => {
                    event.preventDefault()
                    if (draft.trim() === '') return
                    void act('answer', 'answer', { promptId: attempt.prompt.id, value: draft })
                  }}
                >
                  <label className="dsh-sub-login__field">
                    <span className="dsh-sub-login__label">{promptLabel(t, attempt.prompt)}</span>
                    <input
                      className="dsh-sub-login__input"
                      type={attempt.prompt.kind === 'secret' ? 'password' : 'text'}
                      value={draft}
                      placeholder={typeof attempt.prompt.placeholder === 'string' && attempt.prompt.placeholder !== ''
                        ? t('placeholderExample', { value: attempt.prompt.placeholder })
                        : ''}
                      onChange={(event) => { setDraft(event.target.value) }}
                      autoComplete="off"
                      autoCapitalize="off"
                      autoCorrect="off"
                      spellCheck={false}
                      disabled={busy !== null}
                    />
                  </label>
                  <div className="dsh-sub-login__actions">
                    <button
                      type="submit"
                      className="dsh-sub-login__btn dsh-sub-login__btn--primary"
                      disabled={busy !== null || draft.trim() === ''}
                    >
                      {busy === 'answer' ? t('submitting') : t('submit')}
                    </button>
                  </div>
                </form>
              )
              : null}

            <div className="dsh-sub-login__actions">
              <button
                type="button"
                className="dsh-sub-login__btn dsh-sub-login__btn--quiet"
                disabled={busy !== null}
                onClick={() => { void act('cancel', 'cancel') }}
              >
                {busy === 'cancel' ? t('cancelling') : t('cancel')}
              </button>
            </div>
          </div>
        )
        : null}

      {flow !== null && !signedIn && (attempt === null || attempt.active !== true)
        ? (
          <div className="dsh-sub-login__actions">
            <button
              type="button"
              className="dsh-sub-login__btn dsh-sub-login__btn--primary"
              disabled={busy !== null}
              onClick={() => { void act('start', 'start') }}
            >
              {busy === 'start' ? t('starting') : signInLabel}
            </button>
          </div>
        )
        : null}

      {failure !== null && typeof failure.message === 'string'
        ? <p className="dsh-sub-login__error" role="alert">{t('lastFailed', { message: failure.message })}</p>
        : null}

      {actionError !== null
        ? <p className="dsh-sub-login__error" role="alert">{t('actionFailed', { message: actionError })}</p>
        : null}

      {flow !== null
        ? <p className="dsh-sub-login__hint">{t('sharedHint')}</p>
        : null}
    </section>
  )
}

function apply(ctx) {
  ctx.effect(
    () => ctx.locale.register(NS, { en, zh, 'zh-TW': zhTW }),
    'subscription-login: dictionaries',
  )
  const rpc = createRpc(ctx)
  ctx.slots.inject('settings.models.provider-card', () => ctx.slots.register(
    {
      name: 'settings.models.provider-card',
      key: 'llm-pi-ai',
      locale: NS,
      inject: () => ({ rpc }),
    },
    SubscriptionCard,
  ))
}

export default { inject: ['slots', 'locale', 'connection'], apply }
