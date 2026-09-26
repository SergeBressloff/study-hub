// Run with STUDYHUB_FAKE_AGENT=1 (a canned, streamed answer; no key or cost).
// Opens the sample reading, asks a question and waits for the whole answer (thinking, then
// streamed Markdown, then the usage line). Asks again and presses Stop halfway: the partial
// answer must be kept and marked "Stopped.". Checks both are saved in one chat, then switches
// to Local. The screenshot shows the chat.
;(async () => {
  await openReading('Public Policy', 'Hood 1983')
  const box = await until(() => document.querySelector('textarea[aria-label=Question]'))
  const setValue = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set
  const ask = async (text) => {
    setValue.call(box, text)
    box.dispatchEvent(new Event('input', { bubbles: true }))
    await sleep(50)
    box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
  }

  await ask('What are Hood’s four tools of government?')
  await until(() => byText('p', 'Thinking…'))
  await until(() => document.querySelector('[aria-live] table'))
  await until(() => byText('p', '110 out'), 10000)
  const reading = (
    await window.api.invoke('readings:list', (await window.api.invoke('modules:list'))[0].id)
  )[0]

  await ask('And which one matters most?')
  await until(() => byText('[aria-live] p', 'Hood groups'))
  document.querySelector('button[aria-label=Stop]').click()
  await until(() => byText('p', 'Stopped.'))

  const chats = await window.api.invoke('chats:list', reading.id)
  if (chats.length !== 1) throw new Error(`expected 1 chat, got ${chats.length}`)
  const messages = await window.api.invoke('chats:messages', chats[0].id)
  const shape = messages.map((m) => `${m.role}:${m.status}`).join(',')
  if (shape !== 'user:done,assistant:done,user:done,assistant:stopped') throw new Error(shape)
  if (messages[3].text.length === 0 || messages[3].text.length >= messages[1].text.length) {
    throw new Error('the stopped answer should keep only part of the text')
  }
  if ('raw' in messages[1]) throw new Error('raw blocks reached the UI')

  document.querySelector('[role=radio][aria-checked=false]').click()
  await until(() => byText('span', 'gemma4:26b'))
  document.querySelector('[role=radio][aria-checked=false]').click()
  await sleep(200)
  return `chat "${chats[0].title}" · ${shape}`
})()
