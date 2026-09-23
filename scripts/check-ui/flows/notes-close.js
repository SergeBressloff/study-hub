// Types in the reading note and closes the window at once, well within the autosave delay.
// The edit must still reach the file: check "Typed just before closing" is in
// <work folder>/vault/Term 3/Public Policy/Reading notes/*.md afterwards. (No screenshot.)
;(async () => {
  await openReading('Public Policy', 'Hood 1983')
  const editor = await until(() => document.querySelector('.cm-content'))
  await until(() => editor.textContent.includes('# Hood 1983'))
  editor.focus()
  const sel = window.getSelection()
  sel.selectAllChildren(editor)
  sel.collapseToEnd()
  document.execCommand('insertText', false, 'Typed just before closing')
  setTimeout(() => window.close(), 0)
  return 'typed, closing'
})()
