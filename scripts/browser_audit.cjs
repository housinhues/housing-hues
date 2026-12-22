const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.HH_PLAYWRIGHT_PATH || 'playwright');
const origin = process.env.HH_TEST_ORIGIN || 'http://localhost:3000';
const root = path.resolve(__dirname, '..');
const output = '/tmp/housing-hues-qa';
fs.mkdirSync(output, { recursive: true });

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.HH_CHROMIUM || '/usr/bin/chromium', headless: true, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  const problems = [];
  const results = [];
  const routes = JSON.parse(fs.readFileSync(path.join(root, 'manus-routes.json'))).routes;
  for (const width of [390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const route of routes) {
      const response = await page.goto(origin + route.path, { waitUntil: 'networkidle' });
      await page.evaluate(async () => {
        await Promise.all(Array.from(document.images).map(image => {
          image.loading = 'eager';
          return image.decode().catch(() => {});
        }));
      });
      const metrics = await page.evaluate(() => ({
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        h1: document.querySelectorAll('h1').length,
        missingImages: Array.from(document.images).filter(i => !i.complete || i.naturalWidth === 0).map(i => i.getAttribute('src')),
        main: !!document.querySelector('main#main'),
        header: !!document.querySelector('nav[aria-label="Primary navigation"]'),
        footer: !!document.querySelector('footer[data-site-footer]')
      }));
      const item = { width, path: route.path, status: response.status(), ...metrics };
      results.push(item);
      if (item.status !== 200 || item.overflow > 1 || item.h1 !== 1 || item.missingImages.length || !item.main || !item.header || !item.footer) problems.push(item);
      if ((route.path === '/' && [390,1440].includes(width)) || (width === 390 && ['/request.html','/services.html'].includes(route.path)) || (width === 1440 && route.path === '/work.html')) {
        await page.screenshot({ path: path.join(output, (route.path === '/' ? 'home' : route.path.slice(1,-5)) + '-' + width + '.png'), fullPage: true });
      }
    }
    console.log('Viewport checked:', width, 'px;', routes.length, 'routes');
  }
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto(origin + '/', { waitUntil: 'networkidle' });
  const summary = page.locator('details summary').first();
  if (await summary.count()) {
    await summary.focus();
    await page.keyboard.press('Enter');
    if (!await summary.evaluate(el => el.parentElement.open)) problems.push({ interaction: 'Home accordion keyboard activation' });
  }
  await page.keyboard.press('Tab');
  const focus = await page.evaluate(() => ({ tag: document.activeElement?.tagName, outline: getComputedStyle(document.activeElement).outlineStyle }));
  if (focus.outline === 'none') problems.push({ interaction: 'Visible keyboard focus', focus });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  if (await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior) !== 'auto') problems.push({ interaction: 'Reduced motion' });
  await page.goto(origin + '/work.html', { waitUntil: 'networkidle' });
  const filters = page.locator('button[data-filter], [data-filter] button');
  if (await filters.count() > 1) {
    const filter = filters.nth(1);
    await filter.click();
    if (await filter.getAttribute('aria-pressed') !== 'true') problems.push({ interaction: 'Work filter selected state' });
  }
  await page.goto(origin + '/request.html?service=Talent&source=%2Ftalent.html', { waitUntil: 'networkidle' });
  const service = page.locator('select[name="service"]');
  if (await service.count() && await service.inputValue() !== 'Talent') problems.push({ interaction: 'Service preselection' });
  await page.route('**/api/enquiries', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, reference: 'qa-rendered-response-only', notification: 'unavailable' }) }));
  const name = page.locator('[name="name"]');
  const email = page.locator('[name="email"]');
  const message = page.locator('[name="message"]');
  const consent = page.locator('[name="consent"]');
  if (await name.count() && await email.count() && await message.count() && await consent.count()) {
    await name.fill('UI test — never sent to storage');
    await email.fill('ui-test@example.invalid');
    await message.fill('Rendered confirmation test. External side effects are intercepted.');
    await consent.check();
    await page.locator('button[type="submit"]').click();
    await page.waitForTimeout(300);
    const text = await page.locator('body').innerText();
    if (!text.includes('qa-rendered-response-only')) problems.push({ interaction: 'Saved-reference confirmation rendering' });
    if (!/email|notification/i.test(text)) problems.push({ interaction: 'Notification availability disclosure' });
  } else problems.push({ interaction: 'Expected required enquiry controls' });
  const missing = await page.goto(origin + '/not-a-real-housing-hues-page', { waitUntil: 'domcontentloaded' });
  if (missing.status() !== 404) problems.push({ interaction: 'Not-found HTTP status', actual: missing.status() });
  fs.writeFileSync(path.join(output, 'results.json'), JSON.stringify({ results, problems, focus }, null, 2));
  await browser.close();
  if (problems.length) { console.error(JSON.stringify(problems,null,2)); process.exitCode=1; }
  else console.log('PASS: requested viewport widths, images, keyboard interaction, reduced motion, service preselection and confirmation UI. Form transport was intercepted; real storage is verified separately.');
})().catch(error => { console.error(error); process.exitCode=1; });
