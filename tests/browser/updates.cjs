const test = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');

test('Stable releases, preview revisions, skipping, manual checks and errors', async t => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({viewport:{width:760,height:540},reducedMotion:'reduce'});
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => {
    window.__TAURI_INTERNALS__ = {};
    window.releases = ['v1.0.0','v1.0.0.1-alpha','v1.0.0.1-rc.2','v0.9.9','v1.0.1','bad'].map(tag_name => ({tag_name}));
    window.releases.push({tag_name:'v2.0.0',draft:true},{tag_name:'v2.1.0',prerelease:true});
    window.__TAURI__ = {core:{invoke:async (cmd,args) => {
      if (cmd==='get_state') return {settings:{language:'ru'}};
      if (cmd==='check_releases') {
        if (!window.releases) throw Error('offline');
        return window.releases;
      }
      if (cmd==='open_release') window.openedTag=args.tag;
    }}};
  });
  await page.goto(pathToFileURL(require.resolve('../../ui/index.html')).href);
  await page.waitForSelector('#updateDialog[open]');
  assert.equal(await page.textContent('#updateVersion'),'BurnStudio v1.0.0 → v1.0.1');
  await page.click('#updateSkip');
  await page.reload();
  await page.waitForSelector('.slot-card');
  await page.click('#btnSettings');
  await page.click('#updateCheck');
  await page.click('#updateOpen');
  assert.equal(await page.evaluate(()=>window.openedTag),'v1.0.1');
  await page.evaluate(()=>window.releases=[{tag_name:'v1.0.0.1-alpha'}]);
  await page.click('#updateCheck');
  await page.waitForSelector('#updateStatus');
  await page.waitForSelector('#updateDialog',{state:'hidden'});
  await page.check('#updatePreview');
  await page.click('#updateCheck');
  assert.match(await page.textContent('#updateVersion'),/1\.0\.0\.1-alpha$/);
  await page.click('#updateLater');
  await page.evaluate(()=>window.releases=['1.0.2','1.0.10-alpha','1.0.10-rc.2','1.0.10-rc.10','1.0.10-beta','1.0.1.999'].map(tag_name=>({tag_name})));
  await page.click('#updateCheck');
  assert.match(await page.textContent('#updateVersion'),/1\.0\.10-rc\.10$/);
  await page.keyboard.press('Escape');
  await page.evaluate(()=>window.releases=null);
  await page.click('#updateCheck');
  await page.waitForSelector('#updateStatus');
  assert.match(await page.textContent('#updateStatus'),/Не удалось/);
  assert.deepEqual(errors,[]);
});
