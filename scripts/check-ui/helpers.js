// Prepended to every flow. Small helpers for driving the UI from inside the page.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const byText = (sel, text) =>
  [...document.querySelectorAll(sel)].find((e) => e.textContent.includes(text))
const until = async (fn, ms = 8000) => {
  const t = Date.now()
  while (Date.now() - t < ms) {
    const v = await fn()
    if (v) return v
    await sleep(100)
  }
  throw new Error('timeout waiting for: ' + fn.toString().slice(0, 120))
}
const openReading = async (module, title) => {
  byText('button', module).click()
  ;(await until(() => byText('button', title))).click()
  await until(() => document.querySelector('[data-page="1"] .textLayer span'))
}
