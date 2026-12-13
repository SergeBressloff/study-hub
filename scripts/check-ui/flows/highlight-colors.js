// Checks colour choice on new and existing highlights. The toolbar stays open after a colour,
// marks the chosen dot, recolours on a second pick, and its Comment opens the same highlight
// (no second one). In the editor a colour shows on the page at once, Esc puts the old one back,
// and clicking away saves the new one. The screenshot shows the editor mid-change.
;(async () => {
  await openReading('Public Policy', 'Hood 1983')
  await sleep(300)
  const page = document.querySelector('[data-page="1"]')
  const span = [...page.querySelectorAll('.textLayer span')].find((s) =>
    s.firstChild?.textContent.includes('nodality')
  )
  const toolbar = () => document.querySelector('[role="toolbar"]')
  const dot = (root, c) => root.querySelector(`button[aria-label="${c}"]`)
  // The first highlight's colour on the page, as drawn.
  const mark = () => page.querySelector('.mix-blend-multiply > div')
  const drawn = () => getComputedStyle(mark()).backgroundColor
  const saved = async () => {
    const moduleId = (await window.api.invoke('modules:list')).find(
      (m) => m.name === 'Public Policy'
    ).id
    const reading = (await window.api.invoke('readings:list', moduleId)).find((r) =>
      r.title.startsWith('Hood 1983')
    )
    return window.api.invoke('highlights:list', reading.id)
  }

  // Select some text: the toolbar opens.
  const node = span.firstChild
  const range = document.createRange()
  const i = node.textContent.indexOf('nodality')
  range.setStart(node, i)
  range.setEnd(node, Math.min(node.textContent.length, i + 30))
  getSelection().removeAllRanges()
  getSelection().addRange(range)
  const b = range.getBoundingClientRect()
  span.dispatchEvent(
    new MouseEvent('mouseup', { bubbles: true, clientX: b.right, clientY: b.bottom })
  )

  // A colour highlights it and the toolbar stays open, with that dot marked.
  dot(await until(toolbar), 'green').click()
  await until(() => mark())
  await sleep(300)
  if (!toolbar()) throw new Error('the toolbar closed after picking a colour')
  if (dot(toolbar(), 'green').getAttribute('aria-pressed') !== 'true')
    throw new Error('the chosen colour is not marked')
  const green = drawn()

  // A second colour recolours the same highlight.
  dot(toolbar(), 'blue').click()
  await until(() => drawn() !== green)
  await sleep(300)
  let list = await saved()
  if (list.length !== 1 || list[0].color !== 'blue')
    throw new Error('recolour: ' + JSON.stringify(list.map((h) => h.color)))

  // Comment opens the editor for that highlight, without making another.
  byText('[role="toolbar"] button', 'Comment').click()
  const editor = (await until(() => document.querySelector('textarea[aria-label=Comment]')))
    .parentElement
  if (toolbar()) throw new Error('the toolbar stayed open with the editor')
  if ((await saved()).length !== 1) throw new Error('Comment made a second highlight')
  if (dot(editor, 'blue').getAttribute('aria-pressed') !== 'true')
    throw new Error('the editor lacks the chosen colour')

  // In the editor, a colour shows on the page at once; Esc puts the old one back.
  const blue = drawn()
  dot(editor, 'pink').click()
  await until(() => drawn() !== blue, 1000).catch(() => {
    throw new Error('the page did not show the picked colour')
  })
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
  await until(() => !document.querySelector('textarea[aria-label=Comment]'))
  await until(() => drawn() === blue, 1000).catch(() => {
    throw new Error('Esc did not put the old colour back')
  })

  // Clicking away saves a new colour, without Save.
  const r = page.querySelector('.mix-blend-multiply > div').getBoundingClientRect()
  page.dispatchEvent(
    new MouseEvent('click', {
      bubbles: true,
      clientX: r.left + r.width / 2,
      clientY: r.top + r.height / 2
    })
  )
  let ed = (await until(() => document.querySelector('textarea[aria-label=Comment]'))).parentElement
  dot(ed, 'yellow').click()
  await sleep(100)
  document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
  await until(() => !document.querySelector('textarea[aria-label=Comment]'))
  await sleep(300)
  list = await saved()
  if (list[0].color !== 'yellow') throw new Error('click-away did not save: ' + list[0].color)
  if (drawn() === blue) throw new Error('the page still shows the old colour')

  // Leave the editor open mid-change for the screenshot.
  page.dispatchEvent(
    new MouseEvent('click', {
      bubbles: true,
      clientX: r.left + r.width / 2,
      clientY: r.top + r.height / 2
    })
  )
  ed = (await until(() => document.querySelector('textarea[aria-label=Comment]'))).parentElement
  dot(ed, 'pink').click()
  await sleep(200)
  return 'toolbar stays open, recolours, Comment reuses it; editor previews, Esc reverts, click-away saves'
})()
