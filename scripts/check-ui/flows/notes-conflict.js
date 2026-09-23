// Types in the reading note, then changes the file "on disk" before the autosave runs, as
// Obsidian would. The app must not overwrite it: the conflict banner should appear.
;(async () => {
  await openReading('Public Policy', 'Hood 1983')
  const editor = await until(() => document.querySelector('.cm-content'))
  await until(() => editor.textContent.includes('# Hood 1983'))
  const moduleId = (await window.api.invoke('modules:list')).find(
    (m) => m.name === 'Public Policy'
  ).id
  const file = (await window.api.invoke('notes:list', moduleId))[0]

  editor.focus()
  const sel = window.getSelection()
  sel.selectAllChildren(editor)
  sel.collapseToEnd()
  document.execCommand('insertText', false, 'My unsaved edit')

  // The outside edit, straight away (the autosave waits 600 ms).
  const onDisk = await window.api.invoke('notes:read', moduleId, file.relPath)
  await window.api.invoke(
    'notes:write',
    moduleId,
    file.relPath,
    onDisk.content + 'Edited in Obsidian\n',
    onDisk.mtimeMs
  )

  await until(() => byText('button', 'Save mine as a copy'))
  await sleep(1000)
  const after = await window.api.invoke('notes:read', moduleId, file.relPath)
  if (after.content.includes('My unsaved edit')) throw new Error('overwrote the outside edit')
  return 'conflict banner shown; file on disk kept the outside edit'
})()
