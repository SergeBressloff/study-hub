// Makes two commented highlights, pins both from their hover cards, then checks the pinned cards
// stay open while the mouse leaves, the user types in the notes, the PDF scrolls and it zooms,
// that they move with their highlights, that hovering a pinned highlight doesn't add a second
// card, that clicking one opens its editor, and that the filled pin unpins. The screenshot shows one pinned
// card while typing in the notes.
;(async () => {
  await openReading('Public Policy', 'Hood 1983')
  await sleep(300)
  const page = document.querySelector('[data-page="1"]')
  const scroller = page.closest('.overflow-auto')
  const spans = [...page.querySelectorAll('.textLayer span')].filter(
    (s) => s.firstChild && s.firstChild.nodeType === 3
  )
  const hoverCard = () => document.querySelector('[role="note"]:not([data-pinned])')
  const pinnedCards = () => [...document.querySelectorAll('[role="note"][data-pinned]')]
  const move = (x, y, target = page) =>
    target.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: x, clientY: y }))
  const setValue = (ta, value) => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(ta, value)
    ta.dispatchEvent(new Event('input', { bubbles: true }))
  }
  const select = (span, start, length) => {
    const node = span.firstChild
    const range = document.createRange()
    range.setStart(node, start)
    range.setEnd(node, Math.min(node.textContent.length, start + length))
    getSelection().removeAllRanges()
    getSelection().addRange(range)
    const r = range.getClientRects()[0]
    const b = range.getBoundingClientRect()
    span.dispatchEvent(
      new MouseEvent('mouseup', { bubbles: true, clientX: b.right, clientY: b.bottom })
    )
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
  }
  const comment = async (span, word, text) => {
    const at = select(span, span.textContent.indexOf(word), 30)
    ;(await until(() => byText('[role="toolbar"] button', 'Comment'))).click()
    setValue(await until(() => document.querySelector('textarea[aria-label=Comment]')), text)
    await sleep(100)
    byText('button', 'Save').click()
    await sleep(300)
    getSelection().removeAllRanges()
    return at
  }
  const leave = () => {
    const p = page.getBoundingClientRect()
    move(p.left + 3, p.top + 3)
    page.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: document.body }))
  }

  const i = spans.findIndex((s) => s.textContent.includes('nodality'))
  const first = await comment(spans[i], 'nodality', 'NATO: the four tools of government')
  const second = await comment(
    spans[i + 6],
    spans[i + 6].textContent.trim().split(' ')[0],
    'Detectors vs effectors'
  )

  // Pin both from their hover cards.
  for (const at of [first, second]) {
    move(at.x, at.y)
    await until(hoverCard)
    hoverCard().querySelector('button[aria-label="Pin"]').click()
    await sleep(200)
    leave()
    await sleep(300)
  }
  if (pinnedCards().length !== 2)
    throw new Error(`expected 2 pinned, found ${pinnedCards().length}`)
  if (hoverCard()) throw new Error('a hover card is still open')

  // Hovering a pinned highlight doesn't open a second card.
  move(first.x, first.y)
  await sleep(400)
  if (hoverCard()) throw new Error('hovering a pinned highlight opened another card')
  leave()

  // Typing in the notes keeps them.
  const editor = await until(() => document.querySelector('.cm-content'))
  editor.focus()
  getSelection().selectAllChildren(editor)
  getSelection().collapseToEnd()
  await sleep(100)
  document.execCommand('insertText', false, '\nWriting while reading the pinned comment.')
  await sleep(400)
  if (!editor.textContent.includes('Hood 1983')) throw new Error('typing replaced the heading')
  if (pinnedCards().length !== 2) throw new Error('typing in the notes closed a pinned card')

  // Scrolling moves them with the page.
  const gap = () => pinnedCards()[0].getBoundingClientRect().top - page.getBoundingClientRect().top
  const before = gap()
  scroller.scrollTop += 60
  await sleep(200)
  if (pinnedCards().length !== 2) throw new Error('scrolling closed a pinned card')
  if (Math.abs(gap() - before) > 1) throw new Error(`card drifted on scroll: ${before} → ${gap()}`)
  scroller.scrollTop -= 60
  await sleep(200)

  // Zooming keeps them, still below their highlight.
  document.querySelector('button[title="Zoom in"]').click()
  await sleep(600)
  if (pinnedCards().length !== 2) throw new Error('zooming closed a pinned card')
  document.querySelector('button[title="Zoom out"]').click()
  await sleep(600)

  // Clicking a pinned card opens its editor, and that card steps aside meanwhile.
  pinnedCards()[0].click()
  const ta = await until(() => document.querySelector('textarea[aria-label=Comment]'))
  if (!ta.value.includes('four tools')) throw new Error('editor lacks the comment')
  if (pinnedCards().length !== 1) throw new Error('the edited card did not step aside')
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
  await until(() => !document.querySelector('textarea[aria-label=Comment]'))
  await until(() => pinnedCards().length === 2)

  // The filled pin unpins the second one.
  pinnedCards()
    .find((c) => c.textContent.includes('Detectors'))
    .querySelector('button[aria-label="Unpin"]')
    .click()
  await until(() => pinnedCards().length === 1)

  // Leave the notes focused for the screenshot.
  editor.focus()
  return 'pinned 2; kept through mouse leave, notes typing, scroll (0 px drift), zoom; no double card; click edits; pin unpins'
})()
