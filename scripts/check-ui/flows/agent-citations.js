// Run with STUDYHUB_FAKE_AGENT=1 (a canned, streamed answer; no key or cost).
// Asks a question whose answer cites pages two ways: a Claude-style link with the cited
// passage ([p. 1](#page=1 "…")) and a reference written as "(pp. 3–4)", as local models cite.
// Both must show as chips. Clicking "pp. 3–4" must scroll the Reading pane to page 3, and
// "p. 1" back to page 1, whose chip shows the passage on hover. The screenshot shows page 3
// with the chat's chips.
;(async () => {
  await openReading('Public Policy', 'Hood 1983')
  const box = await until(() => document.querySelector('textarea[aria-label=Question]'))
  const setValue = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set
  setValue.call(box, 'Where does Hood explain detectors?')
  box.dispatchEvent(new Event('input', { bubbles: true }))
  await sleep(50)
  box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
  await until(() => byText('p', '110 out'), 10000)

  const indicator = () => byText('span', ' / 6')?.textContent
  const chip = (page) => document.querySelector(`button[data-page-link="${page}"]`)
  await until(() => chip(3))
  if (!chip(1)) throw new Error('no chip for the Claude-style citation')
  if (chip(3).textContent !== 'pp. 3–4') throw new Error(`range chip says "${chip(3).textContent}"`)
  if (!chip(1).title.includes('detect what is happening')) {
    throw new Error(`the p. 1 chip's tooltip is "${chip(1).title}"`)
  }
  if (document.querySelector('a[href^="#page="]')) throw new Error('a citation showed as a link')

  // The chips must stay the same elements while the Reading pane scrolls (not be rebuilt).
  const first = chip(1)
  chip(3).click()
  await until(() => indicator() === '3 / 6')
  if (!first.isConnected) throw new Error('the chips were rebuilt when the page changed')
  first.click()
  await until(() => indicator() === '1 / 6')
  chip(3).click()
  await until(() => indicator() === '3 / 6')
  await sleep(300)
  return `chips: ${chip(1).textContent}, ${chip(3).textContent} · reading pane at ${indicator()}`
})()
