// Opens a note with Obsidian-style frontmatter: it starts folded as a "Properties" pill, and the
// marker next to line 1 shows and hides it again. The screenshot shows it unfolded.
;(async () => {
  await openReading('Public Policy', 'Hood 1983')
  await until(() => document.querySelector('.cm-content')?.textContent.includes('# Hood 1983'))
  const moduleId = (await window.api.invoke('modules:list')).find(
    (m) => m.name === 'Public Policy'
  ).id
  await window.api.invoke(
    'notes:write',
    moduleId,
    'Tagged.md',
    '---\ntags: [policy, tools]\naliases: [NATO]\n---\n\n# Tagged\n\nBody text.\n',
    null
  )

  const select = document.querySelector('select')
  await until(() => [...select.options].some((o) => o.value === 'Tagged.md'))
  Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(
    select,
    'Tagged.md'
  )
  select.dispatchEvent(new Event('change', { bubbles: true }))

  const content = await until(() =>
    [...document.querySelectorAll('.cm-content')].find((e) => e.textContent.includes('# Tagged'))
  )
  await until(() => byText('.cm-content button', 'Properties'))
  const marker = () => document.querySelector('.cm-frontmatter-gutter span')
  const toggle = () => marker().dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))

  toggle()
  await until(() => content.textContent.includes('tags: [policy, tools]'))
  toggle()
  await until(() => !content.textContent.includes('tags:'))
  toggle()
  await until(() => content.textContent.includes('tags:'))
  return 'properties unfold, fold and unfold again; marker now ' + marker().textContent
})()
