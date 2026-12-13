const { app, session } = require("electron");
const fs = require("node:fs"),
  path = require("node:path");
app.setPath("userData", fs.mkdtempSync(path.join(app.getPath("temp"), "glowdeck-test-")));
app.setName("Glowdeck Test");
const timer = setTimeout(() => app.exit(2), 30000);
app.on("browser-window-created", (_, win) => {
  session.defaultSession.setPermissionCheckHandler(() => false);
  session.defaultSession.setDevicePermissionHandler(() => false);
  session.defaultSession.setPermissionRequestHandler((_, __, done) => done(false));
  win.hide();
  let policyError = false;
  win.webContents.on("did-fail-load", (_, code, msg) => console.error(code, msg));
  win.webContents.on("console-message", (e) => {
    if (/Content Security Policy/i.test(e.message)) policyError = true;
    console.log(e.message.slice(0, 125));
  });
  win.webContents.once("did-finish-load", async () => {
    try {
      // The worker can start after did-finish-load on a cold Windows runner.
      const deadline = Date.now() + 10000;
      let ok = false;
      while (!ok && Date.now() < deadline) {
        ok = await win.webContents.executeJavaScript(
          '!!document.querySelector("[data-testid=key-Escape]")?.style.getPropertyValue("--led") && document.body.innerText.includes("Privacy") && document.body.innerText.includes("46 effects")',
        );
        if (!ok) await new Promise((resolve) => setTimeout(resolve, 150));
      }
      console.log("Studio rendered", ok);
      const run = (js) => win.webContents.executeJavaScript(js);
      const wait = () => new Promise((r) => setTimeout(r, 150));
      const click = async (label) => {
        const hit = await run(
          "(()=>{const b=Array.from(document.querySelectorAll('button')).find(x=>x.textContent.trim()===" +
            JSON.stringify(label) +
            "); if(!b||b.disabled)return false; b.click();return true})()",
        );
        if (!hit) throw Error("Missing control " + label);
        await wait();
      };
      if (process.env.GLOWDECK_UI_TEST === "1") {
        const shot = await win.webContents.capturePage();
        fs.writeFileSync(path.join(process.cwd(), "../glow-start.png"), shot.resize({ width: 1000 }).toPNG());
      }
      const desktop = await run("window.studio.status()");
      if(!desktop || desktop.app !== "" || desktop.signal!==null)throw Error("Desktop privacy defaults failed");
      await click("Layers");
      await click("Paint");
      await run("document.querySelector('[data-testid=key-Escape]').click()");
      await wait();
      const led = () => run("document.querySelector('[data-testid=key-Escape]').style.getPropertyValue('--led')");
      const painted = await led();
      if (painted !== "rgb(119 239 198)") throw Error("Paint mismatch " + painted);
      await click("Save scene");
      await click("Blackout");
      if ((await led()) !== "rgb(0 0 0)") throw Error("Blackout failed");
      await click("Restore");
      await click("Scenes");
      await click("New scene");
      await click("My studio");
      await new Promise((r) => setTimeout(r, 950));
      if ((await led()) !== painted) throw Error("Recall failed");
      for (const name of ["Automation", "Tuning", "Timeline", "Layers"]) await click(name);
      await run("window.scrollTo(0,document.body.scrollHeight)");
      await wait();
      if (process.env.GLOWDECK_UI_TEST === "1") {
        const shot = await win.webContents.capturePage();
        fs.writeFileSync(path.join(process.cwd(), "../glow-ui.png"), shot.resize({ width: 850 }).toPNG());
      }
      await click("Tuning");
      await click("Add spectrum layer");
      await click("Layers");
      await click("Demo music");
      await wait();
      if (!(await run("document.body.innerText.includes('End demo')"))) throw Error("Music demo did not start");
      await click("End demo");
      await click("Timeline");
      await click("Add timeline layer");
      await click("Save scene");
      if (!(await run("JSON.parse(localStorage.getItem('deck.library'))[0].layers.length===3")))
        throw Error("Layer save failed");
      await click("Scenes");
      await click("Studio example - Polar signal");
      await click("Save scene");
      await click("Timeline");
      await click("Play saved scenes");
      await click("Next");
      await click("Pause");
      console.log("Editor checks passed");
      clearTimeout(timer);
      app.exit(ok && !policyError ? 0 : 1);
    } catch (e) {
      console.error(e);
      app.exit(1);
    }
  });
});
require("../electron/main.cjs");
