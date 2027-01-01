import { chromium } from 'playwright';
import { mkdirSync } from 'fs';
mkdirSync('../shots', { recursive: true });
// Usage (from a folder that has playwright installed, e.g. ../tools): node shot.mjs '<json steps>'
// Steps: {click:'text'} {xy:[x,y]} {key:'Space'} {eval:'js expr'} {wait:ms} {shot:'name'}  → ../shots/name.png
// Env PORT (default 3000). Any PAGEERR printed at the end is a bug.
const steps = JSON.parse(process.argv[2] || '[]');
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const errs = [];
page.on('pageerror', e => errs.push('PAGEERR ' + e.message));
page.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });
await page.goto('http://localhost:' + (process.env.PORT || 3000) + '', { waitUntil: 'networkidle' });
await page.waitForTimeout(1500);
let i = 0;
for (const s of steps) {
  try {
    if (s.click) await page.getByText(s.click, { exact: !!s.exact }).first().click({ timeout: 4000 });
    if (s.sel) await page.locator(s.sel).first().click({ timeout: 4000 });
    if (s.xy) await page.mouse.click(s.xy[0], s.xy[1]);
    if (s.key) await page.keyboard.press(s.key);
    if (s.eval) console.log('EVAL', JSON.stringify(await page.evaluate(s.eval)));
  } catch (e) { errs.push('STEP ' + JSON.stringify(s) + ' ' + e.message.split('\n')[0]); }
  await page.waitForTimeout(s.wait ?? 800);
  if (s.shot) await page.screenshot({ path: `../shots/${s.shot}.png` });
}
console.log(errs.slice(0, 20).join('\n'));
await browser.close();
