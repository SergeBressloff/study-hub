// Makes a text highlight on page 1 and an area highlight on page 2, picks the first in the
// toolbar's highlights list (it scrolls there and opens its editor), deletes the area from the
// list, then opens the first by clicking it to edit its comment. The screenshot shows the editor.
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
  ;(
    await until(() => document.querySelector('[role="toolbar"] button[aria-label="yellow"]'))
  ).click()
  await sleep(300)
  // The toolbar stays open after a colour: click away to close it.
  document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
  await until(() => !document.querySelector('[role="toolbar"]'))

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
  ;(
    await until(() => document.querySelector('[role="toolbar"] button[aria-label="green"]'))
  ).click()
  await sleep(300)

  byText('button', 'Highlights (').click()
  const listed = (
    await until(() => document.querySelector('[aria-label="Highlights list"]'))
  ).querySelectorAll('li').length
  byText('[aria-label="Highlights list"] button', 'nodality').click()
  await sleep(100)
  if (document.querySelector('[aria-label="Highlights list"]')) throw new Error('list stayed open')

  // Picking it in the list scrolls there and then opens its editor, just below the highlight.
  const opened = await until(
    () => document.querySelector('textarea[aria-label=Comment]'),
    3000
  ).catch(() => {
    throw new Error('the editor did not open from the list')
  })
  const first = document.querySelector('[data-page="1"] .mix-blend-multiply > div')
  const gap = opened.getBoundingClientRect().top - first.getBoundingClientRect().bottom
  if (gap < 0 || gap > 40) throw new Error(`editor is not just below the highlight (${gap} px)`)
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
  await until(() => !document.querySelector('textarea[aria-label=Comment]'))

  // The list's trash button deletes a highlight and the list stays open.
  byText('button', 'Highlights (').click()
  const list = await until(() => document.querySelector('[aria-label="Highlights list"]'))
  const areaRow = [...list.querySelectorAll('li')].find((li) => li.textContent.includes('Area'))
  areaRow.querySelector('button[aria-label="Delete highlight"]').click()
  await until(() => list.querySelectorAll('li').length === listed - 1).catch(() => {
    throw new Error('the list did not lose the deleted highlight')
  })
  if (!document.querySelector('[aria-label="Highlights list"]'))
    throw new Error('list closed on delete')
  if (document.querySelector('[data-page="2"] .mix-blend-multiply > div'))
    throw new Error('the deleted area is still drawn')
  document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
  await sleep(300)
  const mark = document.querySelector('[data-page="1"] .mix-blend-multiply > div')
  const m = mark.getBoundingClientRect()
  mark
    .closest('[data-page]')
    .dispatchEvent(
      new MouseEvent('click', { bubbles: true, clientX: m.left + 5, clientY: m.top + m.height / 2 })
    )
  const ta = await until(() => document.querySelector('textarea[aria-label=Comment]'))
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(
    ta,
    "Hood's NATO scheme"
  )
  ta.dispatchEvent(new Event('input', { bubbles: true }))
  return `${listed} highlights in list; list opens the editor below it; list delete removed the area`
})()
