// Imports two folders, then opens the "⋯" menu on a module. The screenshot shows the grouped
// sidebar with the menu open.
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
  tick('Grammar')
  await sleep(50)
  byText('[role=dialog] button', 'Import 2').click()
  await until(() => byText('nav button', 'Grammar'))
  byText('nav button', 'Public Policy').click()
  await sleep(300)
  const row = byText('nav button', 'Ethics').parentElement
  row.querySelector('button[title="Module options"]').click()
  await sleep(100)
  return [...document.querySelectorAll('nav h3')].map((h) => h.textContent).join(', ')
})()
