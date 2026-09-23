// Makes a text highlight on page 1 and an area highlight on page 2, then opens the first
// one to edit its comment. The screenshot shows the edit popover.
;(async () => {
  await openReading('Public Policy', 'Hood 1983')

  const span = await until(() =>
    [...document.querySelectorAll('[data-page="1"] .textLayer span')].find((s) =>
      s.textContent.includes('nodality')
    )
  )
  const node = span.firstChild
  const i = node.textContent.indexOf('nodality')
  const range = document.createRange()
  range.setStart(node, i)
  range.setEnd(node, Math.min(node.textContent.length, i + 60))
  getSelection().removeAllRanges()
  getSelection().addRange(range)
  const r = range.getBoundingClientRect()
  span.dispatchEvent(
    new MouseEvent('mouseup', { bubbles: true, clientX: r.right, clientY: r.bottom })
  )
  ;(await until(() => document.querySelector('button[title="yellow"]'))).click()
  await sleep(300)

  byText('button', 'Area').click()
  const p2 = document.querySelector('[data-page="2"]')
  p2.scrollIntoView()
  await sleep(300)
  const overlay = p2.querySelector('.cursor-crosshair')
  const b = p2.getBoundingClientRect()
  const ev = (type, fx, fy) =>
    overlay.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        pointerId: 1,
        clientX: b.left + b.width * fx,
        clientY: b.top + b.height * fy
      })
    )
  ev('pointerdown', 0.1, 0.1)
  ev('pointermove', 0.6, 0.2)
  ev('pointerup', 0.6, 0.2)
  ;(await until(() => document.querySelector('button[title="green"]'))).click()
  await sleep(300)

  byText('aside button', 'nodality').click()
  await sleep(800)
  const mark = document.querySelector('[data-page="1"] .mix-blend-multiply > div')
  const m = mark.getBoundingClientRect()
  mark
    .closest('[data-page]')
    .dispatchEvent(
      new MouseEvent('click', { bubbles: true, clientX: m.left + 5, clientY: m.top + m.height / 2 })
    )
  const ta = await until(() => document.querySelector('textarea'))
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(
    ta,
    "Hood's NATO scheme"
  )
  ta.dispatchEvent(new Event('input', { bubbles: true }))
  return document.querySelectorAll('aside li').length + ' highlights in list'
})()
