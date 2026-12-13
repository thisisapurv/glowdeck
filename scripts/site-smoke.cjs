const { app, BrowserWindow } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
app.setPath("userData", fs.mkdtempSync(path.join(app.getPath("temp"), "glow-site-")));
app
  .whenReady()
  .then(async () => {
    const w = new BrowserWindow({
      width: 1280,
      height: 960,
      frame: false,
      useContentSize: true,
      show: false,
      webPreferences: { sandbox: true },
    });
    const run = (js) => w.webContents.executeJavaScript(js);
    const errors = [];
    w.webContents.on("console-message", (event) => {
      if (event.level === "error") errors.push(event.message);
    });
    await w.loadFile(path.resolve("docs/index.html"));
    await run("document.fonts.ready.then(()=>true)");
    for (const width of [1280, 390, 320]) {
      w.setContentSize(width, 960);
      const deadline = Date.now() + 8000;
      while ((await run("window.innerWidth")) !== width) {
        if (Date.now() >= deadline) throw Error("Viewport did not reach " + width);
        await new Promise((res) => setTimeout(res, 100));
      }
      const result = await run(`(()=>{
      const $=s=>document.querySelector(s), next=$('#next'),pause=$('#pause');
      const names=[];
      for(let i=0;i<8;i++){
        names.push($('#effect').textContent);
        next.click();
        if([...document.querySelectorAll('#board span')].some(k=>!k.style.getPropertyValue('--rgb')||k.style.getPropertyValue('--rgb').includes('NaN')))throw Error('Bad LED');
      }
      const before=pause.textContent;pause.click();
      const ok=pause.textContent!==before;pause.click();
      return [innerWidth,document.body.scrollWidth+innerWidth-document.documentElement.clientWidth,document.querySelectorAll('#board span').length,new Set(names).size,ok]
    })()`);
      console.log(result);
      if (result[0] !== width || result[1] > width || result[2] !== 61 || result[3] !== 8 || !result[4])
        throw Error("Site check failed");
      if (process.env.GLOWDECK_UI_TEST === "1")
        fs.writeFileSync(
          path.resolve("../site-" + width + ".png"),
          (await w.webContents.capturePage()).resize({ width: Math.min(820, width) }).toPNG(),
        );
    }
    if (errors.length) throw Error(errors.join(", "));
    app.exit(0);
  })
  .catch((e) => {
    console.error(e);
    app.exit(1);
  });
