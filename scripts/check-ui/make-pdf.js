const { app, BrowserWindow } = require('electron')
const fs = require('fs')
const para = (n) =>
  `<p>${'Governments have four basic resources for shaping society: nodality, treasure, authority and organisation. Each tool can be used to detect what is happening in society or to effect change within it. '.repeat(n)}</p>`
let html =
  '<html><body style="font-family: Georgia, serif; font-size: 13pt; line-height: 1.5; margin: 0; text-align: justify">'
for (let i = 1; i <= 6; i++)
  html += `<h1 style="font-size:20pt">${i}. The Tools of Government — Part ${i}</h1>${para(3)}${para(4)}<h2>Detectors and effectors</h2>${para(5)}<div style="page-break-after:always"></div>`
html += '</body></html>'
app.whenReady().then(async () => {
  const w = new BrowserWindow({ show: false })
  await w.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html))
  fs.writeFileSync(
    process.argv[2],
    await w.webContents.printToPDF({ pageSize: 'A4', margins: { marginType: 'default' } })
  )
  app.quit()
})
