// Collapses the agent pane, then highlights a selection that runs across several lines of
// justified text and saves it with a comment. Every word should stay covered, with no gaps.
;(async () => {
  byText('button', '»').click()
  await openReading('Public Policy', 'Hood 1983')
  await sleep(300)

  const spans = [...document.querySelectorAll('[data-page="1"] .textLayer span')].filter(
    (s) => s.firstChild && s.firstChild.nodeType === 3
  )
  const first = spans.findIndex((s) => s.textContent.includes('nodality'))
  const start = spans[first].firstChild
  const end = spans[first + 6].firstChild
  const range = document.createRange()
  range.setStart(start, start.textContent.indexOf('nodality'))
  range.setEnd(end, Math.floor(end.textContent.length / 2))
  getSelection().removeAllRanges()
  getSelection().addRange(range)
  const r = range.getBoundingClientRect()
  spans[first].dispatchEvent(
    new MouseEvent('mouseup', { bubbles: true, clientX: r.right, clientY: r.bottom })
  )
  ;(await until(() => byText('[role="toolbar"] button', 'Comment'))).click()
  const ta = await until(() => document.querySelector('textarea[aria-label=Comment]'))
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(ta, 'Four tools')
  ta.dispatchEvent(new Event('input', { bubbles: true }))
  await sleep(100)
  byText('button', 'Save').click()
  await sleep(300)
  getSelection().removeAllRanges()
  const bars = document.querySelectorAll('[data-page="1"] .mix-blend-multiply > div').length
  return `${spans.length} spans on page 1, highlight drawn as ${bars} bars`
})()
