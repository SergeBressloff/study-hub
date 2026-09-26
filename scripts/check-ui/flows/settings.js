// Opens Settings with ⌘, and saves a wrong Claude key. Anthropic must reject it (a real
// network call), the dialog must say why, and the key must not be saved. The Settings button
// at the foot of the Library pane must open the same dialog. The screenshot shows the error.
;(async () => {
  window.dispatchEvent(new KeyboardEvent('keydown', { key: ',', metaKey: true, bubbles: true }))
  const dialog = await until(() => document.querySelector('[role=dialog][aria-label=Settings]'))
  const input = await until(() => dialog.querySelector('input[aria-label="Claude API key"]'))
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
  setValue.call(input, 'sk-ant-not-a-real-key')
  input.dispatchEvent(new Event('input', { bubbles: true }))
  await sleep(100)
  byText('[role=dialog] button', 'Save').click()
  const alert = await until(() => dialog.querySelector('[role=alert]'), 20000)
  const status = await window.api.invoke('models:status')
  if (status.claude.hasKey) throw new Error('a rejected key was saved')
  const local = dialog.textContent.match(/Running|Installed, but not running|Not installed/)?.[0]

  // Close with Done, then reopen from the Library pane's Settings button.
  byText('[role=dialog] button', 'Done').click()
  await until(() => !document.querySelector('[role=dialog]'))
  byText('button', 'Settings').click()
  const again = await until(() => document.querySelector('[role=dialog][aria-label=Settings]'))
  const input2 = again.querySelector('input[aria-label="Claude API key"]')
  setValue.call(input2, 'sk-ant-not-a-real-key')
  input2.dispatchEvent(new Event('input', { bubbles: true }))
  await sleep(100)
  byText('[role=dialog] button', 'Save').click()
  await until(() => again.querySelector('[role=alert]'), 20000)
  return `error: "${alert.textContent}" · local: ${local} · key saved: ${status.claude.hasKey}`
})()
