// Creates a note with "+", types in it, and checks it's saved at the top of the notes folder.
// Also checks the reading note is plain (no frontmatter, no Properties pill).
;(async () => {
  await openReading('Public Policy', 'Hood 1983')
  const readingNote = await until(() => document.querySelector('.cm-content'))
  await until(() => readingNote.textContent.includes('# Hood 1983'))
  if (document.querySelector('.cm-foldPlaceholder, [title="Show the frontmatter"]')) {
    throw new Error('reading note has a Properties pill')
  }

  document.querySelector('button[title="New note in this module"]').click()
  const input = await until(() => document.querySelector('[role="dialog"] input'))
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(
    input,
    'Essay ideas'
  )
  input.dispatchEvent(new Event('input', { bubbles: true }))
  await sleep(100)
  byText('[role="dialog"] button', 'Create').click()

  const editor = await until(() =>
    [...document.querySelectorAll('.cm-content')].find((e) =>
      e.textContent.includes('# Essay ideas')
    )
  )
  editor.focus()
  const sel = window.getSelection()
  sel.selectAllChildren(editor)
  sel.collapseToEnd()
  document.execCommand('insertText', false, 'Compare Hood with Salamon on policy tools.')

  const moduleId = (await window.api.invoke('modules:list')).find(
    (m) => m.name === 'Public Policy'
  ).id
  let content = ''
  await until(async () => {
    content = (await window.api.invoke('notes:read', moduleId, 'Essay ideas.md')).content
    return content.includes('Salamon')
  }, 5000).catch(() => {
    throw new Error('not saved: ' + content)
  })
  const picked = document.querySelector('select').selectedOptions[0].textContent
  return `picker shows "${picked}"; saved: ${JSON.stringify(content)}`
})()
