// Run with STUDYHUB_FAKE_AGENT=1. Ticks "Local models only" in Edit module for Public Policy,
// then checks the Library's "local" badge, that the agent's Claude switch is disabled and that
// a question goes to the local model. The screenshot shows the answer and the badge.
;(async () => {
  const row = byText('nav button', 'Public Policy').parentElement
  row.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 120, clientY: 120 }))
  ;(await until(() => byText('[role=menuitem]', 'Edit'))).click()
  const dialog = await until(() => document.querySelector('[role=dialog]'))
  byText('[role=dialog] label', 'Local models only').querySelector('input').click()
  await sleep(50)
  byText('[role=dialog] button', 'Save').click()
  await until(() => byText('nav span', 'local'))

  await openReading('Public Policy', 'Hood 1983')
  const claude = await until(() => byText('[role=radio]', 'Claude'))
  if (!claude.disabled) throw new Error('Claude can still be chosen for a local-only module')
  if (byText('[role=radio]', 'Local').getAttribute('aria-checked') !== 'true') {
    throw new Error('Local is not selected')
  }

  const box = document.querySelector('textarea[aria-label=Question]')
  const setValue = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set
  setValue.call(box, 'Summarise the tools')
  box.dispatchEvent(new Event('input', { bubbles: true }))
  await sleep(50)
  box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
  await until(() => byText('p', '110 out'), 10000)
  const meta = byText('p', '110 out').textContent
  if (!meta.startsWith('gemma4:26b')) throw new Error(`answered by: ${meta}`)
  return `${dialog ? 'saved' : ''} · ${meta}`
})()
