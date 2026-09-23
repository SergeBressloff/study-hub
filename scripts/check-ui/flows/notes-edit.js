// Opens the sample reading, which creates its note, types into the note and checks that the
// autosave reached the .md file on disk.
;(async () => {
  await openReading('Public Policy', 'Hood 1983')
  const editor = await until(() => document.querySelector('.cm-content'))
  await until(() => editor.textContent.includes('# Hood 1983'))

  // Put the cursor at the end and type, the way a user would.
  editor.focus()
  const sel = window.getSelection()
  sel.selectAllChildren(editor)
  sel.collapseToEnd()
  await sleep(100)
  document.execCommand('insertText', false, 'Hood sorts government tools into **NATO**: ')
  document.execCommand('insertText', false, 'nodality, authority, treasure and organisation.')

  // Wait for the autosave to reach the file on disk.
  const moduleId = (await window.api.invoke('modules:list')).find(
    (m) => m.name === 'Public Policy'
  ).id
  const file = (await window.api.invoke('notes:list', moduleId)).find((f) =>
    f.relPath.startsWith('Reading notes/Hood 1983')
  )
  let content = ''
  await until(async () => {
    content = (await window.api.invoke('notes:read', moduleId, file.relPath)).content
    return content.includes('organisation.')
  }, 5000).catch(() => {
    throw new Error('not saved: ' + content)
  })
  await until(() => document.querySelector('[data-save-status="saved"]'))
  return 'saved to disk: ' + JSON.stringify(content)
})()
