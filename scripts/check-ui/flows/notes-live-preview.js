// Types headings and inline styles into the reading's note, then checks Live Preview: the marks
// are hidden away from the cursor, come back on the cursor's line (only while the editor has
// focus), and stay in the file on disk.
;(async () => {
  await openReading('Public Policy', 'Hood 1983')
  const editor = await until(() => document.querySelector('.cm-content'))
  await until(() => editor.textContent.includes('Hood 1983'))

  editor.focus()
  const sel = window.getSelection()
  sel.selectAllChildren(editor)
  sel.collapseToEnd()
  await sleep(100)
  const typed = [
    '',
    '## Tools of government',
    'Hood calls them **NATO**, and *nodality* comes first.',
    'Not ~~treasure~~ but `organisation` here.',
    '### Detectors ###',
    ''
  ].join('\n')
  document.execCommand('insertText', false, typed)
  await sleep(200)

  const lineText = (i) => editor.querySelectorAll('.cm-line')[i].textContent
  const shown = () => [...editor.querySelectorAll('.cm-line')].map((l) => l.textContent)
  const away = shown()
  for (const mark of ['#', '**', '~~', '`'])
    if (away.join('\n').includes(mark))
      throw new Error(`"${mark}" still shown: ${away.join(' | ')}`)

  // Put the cursor on the "Tools of government" heading: its marks come back.
  const heading = [...editor.querySelectorAll('.cm-line')].findIndex((l) =>
    l.textContent.includes('Tools of government')
  )
  const r = document.createRange()
  const line = editor.querySelectorAll('.cm-line')[heading]
  r.setStart(document.createTreeWalker(line, NodeFilter.SHOW_TEXT).nextNode(), 2)
  sel.removeAllRanges()
  sel.addRange(r)
  await until(() => lineText(heading).startsWith('## '), 2000).catch(() => {
    throw new Error('marks not back on cursor line: ' + lineText(heading))
  })

  // Leaving the editor hides them again, even on the cursor's line.
  editor.blur()
  await until(() => !lineText(heading).startsWith('#'), 2000).catch(() => {
    throw new Error('marks still shown after leaving the editor: ' + lineText(heading))
  })
  editor.focus()

  // The file keeps every mark.
  const moduleId = (await window.api.invoke('modules:list')).find(
    (m) => m.name === 'Public Policy'
  ).id
  const file = (await window.api.invoke('notes:list', moduleId)).find((f) =>
    f.relPath.startsWith('Reading notes/Hood 1983')
  )
  let content = ''
  await until(async () => {
    content = (await window.api.invoke('notes:read', moduleId, file.relPath)).content
    return content.includes('### Detectors ###') && content.includes('**NATO**')
  }, 5000).catch(() => {
    throw new Error('marks missing on disk: ' + content)
  })

  // Back to the end for the screenshot, so only the empty last line is active.
  sel.selectAllChildren(editor)
  sel.collapseToEnd()
  await sleep(200)
  return 'hidden away from cursor: ' + JSON.stringify(away)
})()
