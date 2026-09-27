// Run with STUDYHUB_FAKE_AGENT=1 (a canned, streamed answer; no key or cost). The fake agent
// ends each answer with "Fake agent saw: …", saying what it was sent.
// Adds a commented highlight and a note, goes to page 3 and checks the line above the question
// box ("PDF · 1 highlight · note · p. 3"). Then checks what reached the model: everything on
// the first question, nothing new on an unchanged follow-up, only the page after moving to
// page 5, and for the local model the reading's text with the highlights, note and page every
// time. The screenshot shows the chat and the line in Local mode.
;(async () => {
  await openReading('Public Policy', 'Hood 1983')
  const mod = (await window.api.invoke('modules:list'))[0]
  const reading = (await window.api.invoke('readings:list', mod.id))[0]
  await window.api.invoke('highlights:create', {
    readingId: reading.id,
    kind: 'text',
    page: 2,
    rects: [{ x: 0.1, y: 0.2, width: 0.3, height: 0.02 }],
    text: 'Governments have four basic resources',
    comment: 'The key list'
  })
  const note = await window.api.invoke('notes:openForReading', reading.id)
  await window.api.invoke(
    'notes:write',
    mod.id,
    note.relPath,
    `${note.content}Nodality comes first.\n`,
    note.mtimeMs
  )

  const box = await until(() => document.querySelector('textarea[aria-label=Question]'))
  const setValue = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set
  const indicator = () => byText('span', ' / 6')?.textContent
  const line = () => document.querySelector('[data-agent-context]')?.textContent
  const seen = () =>
    [...document.querySelectorAll('em')]
      .filter((e) => !e.closest('[aria-live]') && e.textContent.startsWith('Fake agent saw'))
      .map((e) => e.textContent)
  const goTo = async (page) => {
    document.querySelector(`[data-page="${page}"]`).scrollIntoView()
    await until(() => indicator() === `${page} / 6`)
  }
  const ask = async (text) => {
    const before = seen().length
    box.focus()
    setValue.call(box, text)
    box.dispatchEvent(new Event('input', { bubbles: true }))
    await sleep(50)
    box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    await until(() => seen().length === before + 1, 10000)
    return seen()[before]
  }
  const expectSeen = (got, want) => {
    if (got !== want) throw new Error(`expected "${want}", got "${got}"`)
  }

  await goTo(3)
  box.focus()
  await until(() => line() === 'PDF · 1 highlight · note · p. 3')

  expectSeen(await ask('What is nodality?'), 'Fake agent saw: PDF · new: page 3, 1 highlight, note')
  expectSeen(await ask('And authority?'), 'Fake agent saw: PDF · new: nothing')
  await goTo(5)
  expectSeen(await ask('What about page 5?'), 'Fake agent saw: PDF · new: page 5')

  document.querySelector('[role=radio][aria-checked=false]').click()
  await until(() => byText('span', 'gemma4:26b'))
  await until(() => line() === 'text, 6 pp. · 1 highlight · note · p. 5')
  expectSeen(
    await ask('Summarise it'),
    'Fake agent saw: text pp. 1–6 · new: page 5, 1 highlight, note'
  )
  const title = document.querySelector('[data-agent-context]').title
  if (!title.includes('the text of all 6 pages')) throw new Error(`tooltip: ${title}`)
  await sleep(200)
  return `line: ${line()} · 4 questions sent the right context`
})()
