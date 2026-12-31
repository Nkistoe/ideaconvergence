import { chromium } from 'playwright-core';
const routes = ['/', '/ai', '/flow', '/approvals', '/activity', '/settings', '/ide'];
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
const problems = [];
page.on('console', m => { if (m.type() === 'error') problems.push(`[console] ${m.text().slice(0,200)}`); });
page.on('pageerror', e => problems.push(`[pageerror] ${e.message.slice(0,200)}`));
for (const r of routes) {
  problems.length = 0;
  await page.goto('http://127.0.0.1:8080' + r, { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForTimeout(1200);
  const text = (await page.locator('body').innerText()).replace(/\s+/g,' ');
  await page.screenshot({ path: `/tmp/shot${r.replace(/\//g,'_') || '_root'}.png`, fullPage: false });
  const uniq = [...new Set(problems)];
  console.log(`\n### ${r}  len=${text.length}`);
  console.log('  text: ' + text.slice(0, 180));
  if (uniq.length) console.log('  ERRORS:\n' + uniq.map(p=>'   - '+p).join('\n'));
  else console.log('  no console/page errors');
}
await browser.close();
