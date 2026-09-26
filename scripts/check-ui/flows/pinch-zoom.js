// Pinches in over the word "nodality" on page 1, the way a trackpad does (ctrl+wheel events).
// Checks, frame by frame, that the spot under the pointer stays put while pinching, and that
// nothing moves at all when the pages redraw sharp afterwards.
// The screenshot shows the page zoomed in around that word.
;(async () => {
  await openReading('Public Policy', 'Hood 1983')
  await sleep(300)
  const word = () =>
    [...document.querySelectorAll('[data-page="1"] .textLayer span')].find((s) =>
      s.textContent.includes('nodality')
    )
  const page = document.querySelector('[data-page="1"]')
  const scroller = page.closest('.overflow-auto')
  const label = document.querySelector('button[title^="Fit width"]')

  // One pinch of `steps` events over (x, y). Returns how far the spot under the pointer drifted
  // while pinching, and how far the page moved during the sharp redraw afterwards.
  const pinch = async (x, y, deltaY, steps) => {
    // The spot as fractions of the page, to follow it while the text layer is stale.
    const p0 = page.getBoundingClientRect()
    const fx = (x - p0.left) / p0.width
    const fy = (y - p0.top) / p0.height
    const samples = []
    let sampling = true
    const sample = () => {
      const p = page.getBoundingClientRect()
      const drift = Math.max(
        Math.abs(p.left + fx * p.width - x),
        Math.abs(p.top + fy * p.height - y)
      )
      samples.push({ t: performance.now(), left: p.left, top: p.top, width: p.width, drift })
      if (sampling) requestAnimationFrame(sample)
    }
    requestAnimationFrame(sample)

    let covered = false
    for (let i = 0; i < steps; i++) {
      const ev = new WheelEvent('wheel', {
        bubbles: true,
        cancelable: true,
        ctrlKey: true,
        deltaY,
        clientX: x,
        clientY: y
      })
      scroller.dispatchEvent(ev)
      if (!ev.defaultPrevented) throw new Error('pinch event was not captured')
      await sleep(16)
      covered ||= page.querySelector('canvas.invisible')?.style.visibility === 'visible'
    }
    const lastPinch = performance.now()
    if (!covered) throw new Error('the stretched backdrop never covered the page while pinching')

    // Wait for the sharp redraw to finish, then a little longer.
    await sleep(200)
    await until(() => {
      const canvas = page.querySelector('.react-pdf__Page__canvas')
      const backdrop = page.querySelector('canvas.invisible')
      return canvas.style.visibility !== 'hidden' && backdrop.style.visibility !== 'visible'
    })
    await sleep(300)
    sampling = false

    const during = samples.filter((s) => s.t <= lastPinch)
    const settled = samples.filter((s) => s.t > lastPinch + 40)
    const ref = settled[0]
    const jump = Math.max(
      ...settled.map((s) =>
        Math.max(
          Math.abs(s.left - ref.left),
          Math.abs(s.top - ref.top),
          Math.abs(s.width - ref.width)
        )
      )
    )
    if (jump > 0.5) throw new Error(`page moved ${jump.toFixed(1)}px during the redraw`)
    return {
      zoom: label.textContent,
      drift: Math.max(...during.map((s) => s.drift)).toFixed(1),
      frames: settled.length,
      jump: jump.toFixed(1)
    }
  }

  const w = (await until(word)).getBoundingClientRect()
  const x = w.left + w.width / 2
  const y = w.top + w.height / 2

  // In: twenty small steps, e^(20 × 5 / 100) ≈ 2.7×. The spot must stay under the pointer.
  const zoomIn = await pinch(x, y, -5, 20)
  if (zoomIn.drift > 1.5) throw new Error(`spot drifted ${zoomIn.drift}px while pinching in`)
  const after = word().getBoundingClientRect()
  const off = Math.max(
    Math.abs(after.left + after.width / 2 - x),
    Math.abs(after.top + after.height / 2 - y)
  ).toFixed(1)

  // A plain two-finger scroll must still scroll normally.
  const plain = new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: 40 })
  scroller.dispatchEvent(plain)
  if (plain.defaultPrevented) throw new Error('plain scroll was blocked')

  // Out again to below fit-width, where the page re-centres (so it can't stay under the
  // pointer sideways), with another page's gap in view. The redraw must still not move anything.
  const zoomOut = await pinch(x, y, 5, 40)

  return (
    `in: zoom ${zoomIn.zoom}, max drift ${zoomIn.drift}px, redraw moved ${zoomIn.jump}px ` +
    `over ${zoomIn.frames} frames, word ${off}px from pointer after redraw; ` +
    `out: zoom ${zoomOut.zoom}, redraw moved ${zoomOut.jump}px over ${zoomOut.frames} frames`
  )
})()
