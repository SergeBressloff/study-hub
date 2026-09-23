// Opens the Edit dialog for Public Policy, which is linked to its vault folder.
;(async () => {
  const row = byText('nav button', 'Public Policy').parentElement
  row.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 120, clientY: 120 }))
  ;(await until(() => byText('[role=menuitem]', 'Edit'))).click()
  const dialog = await until(() => document.querySelector('[role=dialog]'))
  return dialog.textContent.slice(0, 200)
})()
