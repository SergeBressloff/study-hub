// Opens "Import from folders" (the folder picker returns the test vault), ticks two folders
// and edits one group. The screenshot shows the checklist before importing.
;(async () => {
  byText('button', '+').click()
  ;(await until(() => byText('[role=menuitem]', 'Import from folders'))).click()
  const dialog = await until(() => document.querySelector('[role=dialog]'))
  const tick = (name) =>
    [...dialog.querySelectorAll('label')]
      .find((l) => l.textContent.trim() === name)
      .querySelector('input')
      .click()
  tick('Ethics')
  await sleep(50)
  tick('AI')
  await sleep(100)
  const group = await until(() => dialog.querySelector('input[aria-label="Group for AI"]'))
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(group, 'Personal')
  group.dispatchEvent(new Event('input', { bubbles: true }))
  await sleep(100)
  return [...dialog.querySelectorAll('li')].map((li) => li.textContent.trim()).join(' | ')
})()
