// Makes a highlight with a comment (toolbar → Comment) and a plain one (toolbar → a colour),
// then checks the hover card: it appears over the commented highlight and its marker after a
// short delay, never over the plain one, stays open while the mouse moves into it, hides on
// scroll, and opens the editor when clicked. In the editor, Esc discards and clicking away
// saves. The screenshot shows the card and the marker.
;(async () => {
  await openReading('Public Policy', 'Hood 1983')
  await sleep(300)
  const page = document.querySelector('[data-page="1"]')
  const scroller = page.closest('.overflow-auto')
  const spans = [...page.querySelectorAll('.textLayer span')].filter(
    (s) => s.firstChild && s.firstChild.nodeType === 3
  )
  const card = () => document.querySelector('[role="note"]')
  const move = (x, y, target = page) =>
    target.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: x, clientY: y }))
  const setValue = (ta, value) => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(ta, value)
    ta.dispatchEvent(new Event('input', { bubbles: true }))
  }

  // Selects `length` characters of a span and releases the mouse. Returns the middle of the
  // selection's first line, to hover over later.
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

  // A highlight with a comment.
  const i = spans.findIndex((s) => s.textContent.includes('nodality'))
  const commented = select(spans[i], spans[i].textContent.indexOf('nodality'), 40)
  ;(await until(() => byText('[role="toolbar"] button', 'Comment'))).click()
  setValue(
    await until(() => document.querySelector('textarea[aria-label=Comment]')),
    "Hood's NATO scheme:\nthe four tools of government"
  )
  await sleep(100)
  byText('button', 'Save').click()
  await sleep(300)
  getSelection().removeAllRanges()

  // A plain highlight a few lines down: one click on a colour, no comment.
  const plain = select(spans[i + 8], 0, 25)
  ;(
    await until(() => document.querySelector('[role="toolbar"] button[aria-label="green"]'))
  ).click()
  await sleep(300)
  // The toolbar stays open after a colour: click away to close it.
  document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
  await until(() => !document.querySelector('[role="toolbar"]'))
  getSelection().removeAllRanges()

  const markers = page.querySelectorAll('[data-highlight-id]')
  if (markers.length !== 1) throw new Error(`expected 1 comment marker, found ${markers.length}`)

  // The plain highlight shows nothing.
  move(plain.x, plain.y)
  await sleep(400)
  if (card()) throw new Error('a highlight without a comment showed a card')

  // The commented one shows its comment, after a short delay.
  move(commented.x, commented.y)
  const t0 = performance.now()
  if (card()) throw new Error('the card appeared with no delay')
  await until(card)
  const delay = Math.round(performance.now() - t0)
  if (!card().textContent.includes('the four tools')) throw new Error('card lacks the comment')

  // Leaving the highlight and entering the card within the grace period keeps it open.
  const p = page.getBoundingClientRect()
  move(p.left + 3, p.top + 3)
  await sleep(100)
  // React reads enter/leave from the mouseout of the element being left.
  page.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: card() }))
  await sleep(300)
  if (!card()) throw new Error('the card closed while the mouse was in it')
  // Leaving the card closes it.
  card().dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: page }))
  await until(() => !card())

  // Scrolling hides it.
  move(commented.x, commented.y)
  await until(card)
  scroller.scrollTop += 40
  await until(() => !card())
  scroller.scrollTop -= 40
  await sleep(200)

  // Hovering the marker shows it too, and clicking the card opens the editor.
  const m = markers[0].getBoundingClientRect()
  move(m.left + m.width / 2, m.top + m.height / 2, markers[0])
  await until(card)
  card().click()
  let ta = await until(() => document.querySelector('textarea[aria-label=Comment]'))
  if (!ta.value.includes('the four tools')) throw new Error('editor lacks the comment')
  if (document.activeElement !== ta) throw new Error('the editor did not focus its text area')

  // Esc discards an edit.
  setValue(ta, 'Discard me')
  await sleep(100)
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
  await until(() => !document.querySelector('textarea[aria-label=Comment]'))
  move(commented.x, commented.y)
  await until(() => card()?.textContent.includes('the four tools'))

  // Clicking away saves.
  card().click()
  ta = await until(() => document.querySelector('textarea[aria-label=Comment]'))
  setValue(ta, ta.value + '\nSaved by clicking away')
  await sleep(100)
  page.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
  await until(() => !document.querySelector('textarea[aria-label=Comment]'))
  // The saved comment shows on hover, and the card stays up for the screenshot.
  move(commented.x, commented.y)
  await until(() => card()?.textContent.includes('Saved by clicking away'))
  return `card after ${delay} ms; plain highlight: no card; grace, scroll, marker, click-to-edit, Esc discards and click-away saves OK`
})()
