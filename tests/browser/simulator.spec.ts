import { expect, test } from './fixtures';
import { mockedDecision } from '../fixtures';
test('initial city, lifecycle, controls, and explicitly mocked Jev outage', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  await page.route('**/api/jev', route => route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'Jev disconnected — mocked browser failure test', code: 'CONNECTION' }) }));
  await page.goto('/'); await expect(page.getByRole('heading', { name: 'Jev Drive' })).toBeVisible(); await expect(page.locator('canvas')).toBeVisible();
  await page.getByTestId('play-pause').click(); await expect(page.getByTestId('connection')).toContainText('Jev disconnected'); await expect(page.getByRole('alert').filter({ hasText: 'mocked browser failure test' })).toBeVisible();
  await expect(page.getByTestId('sim-time')).not.toHaveText('00:00'); await expect(page.getByTestId('speed')).toContainText('0'); await expect(page.getByTestId('decision-count')).toHaveText('0');
  await page.getByTestId('play-pause').click(); await expect(page.getByTestId('play-pause')).toContainText('Resume'); const paused = await page.getByTestId('sim-time').innerText(); await page.waitForTimeout(1100); await expect(page.getByTestId('sim-time')).toHaveText(paused);
  await page.getByTestId('play-pause').click(); await expect(page.getByTestId('play-pause')).toContainText('Pause');
  await page.getByRole('button', { name: 'Restart simulation', exact: true }).click(); await expect(page.getByTestId('sim-time')).toHaveText('00:00'); await expect(page.getByTestId('play-pause')).toContainText('Start');
  await page.getByLabel('Traffic scenario').selectOption('bottleneck'); await expect(page.getByLabel('Traffic scenario')).toHaveValue('bottleneck');
  await page.getByLabel('Camera mode').selectOption('aerial'); await page.getByRole('button', { name: 'Simulation speed 2x' }).click(); await page.getByRole('button', { name: 'How it works' }).click(); await expect(page.getByRole('dialog')).toBeVisible(); await page.getByRole('button', { name: 'Close explanation' }).click();
  await page.screenshot({ path: 'test-results/city-desktop.png' }); expect(errors).toEqual([]);
});
test('narrow screen retains usable controls without horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.getByTestId('play-pause')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  await page.getByRole('button', { name: 'Simulation settings' }).click();
  await expect(page.getByLabel('Graphics quality')).toBeVisible();
  await page.getByLabel('Graphics quality').selectOption('low');
  await page.getByRole('button', { name: 'Close settings' }).click();
  expect(await page.locator('.workspace').evaluate(el => el.scrollHeight <= el.clientHeight + 2)).toBe(true);
  await page.screenshot({ path: 'test-results/city-mobile.png', fullPage: true });
});
test('short landscape and wide screens keep the drive and controls on screen', async ({ page }) => {
  for (const size of [{ width: 844, height: 390 }, { width: 1920, height: 1080 }, { width: 2560, height: 1080 }]) {
    await page.setViewportSize(size);
    await page.goto('/');
    await expect(page.getByTestId('play-pause')).toBeVisible();
    await expect(page.locator('canvas')).toBeVisible();
    const metrics = await page.evaluate(() => {
      const play = document.querySelector('[data-testid=play-pause]')!.getBoundingClientRect();
      const canvas = document.querySelector('canvas')!.getBoundingClientRect();
      return {
        overflowX: document.documentElement.scrollWidth > innerWidth + 1,
        playVisible: play.top >= 0 && play.bottom <= innerHeight + 1 && play.width > 40,
        canvasVisible: canvas.width > 180 && canvas.height > 140 && canvas.bottom <= innerHeight + 8,
      };
    });
    expect(metrics).toEqual({ overflowX: false, playVisible: true, canvasVisible: true });
  }
});
test('explicitly mocked connection loss stops a moving vehicle without creating AI decisions', async ({ page }) => {
  let calls = 0;
  await page.route('**/api/jev', route => {
    calls++;
    return route.fulfill(calls <= 2 ? { status: 200, contentType: 'application/json', body: JSON.stringify(mockedDecision()) } : { status: 503, contentType: 'application/json', body: JSON.stringify({ code: 'CONNECTION', error: 'Connection interrupted — mocked failure test' }) });
  });
  await page.goto('/'); await page.getByTestId('play-pause').click();
  await expect.poll(async () => Number((await page.getByTestId('speed').innerText()).replace(/[^0-9]/g, ''))).toBeGreaterThan(0);
  await expect(page.getByTestId('connection')).toContainText('Jev disconnected');
  await expect(page.getByTestId('speed')).toHaveText('0km/h', { timeout: 10000 });
  await expect(page.getByTestId('decision-count')).toHaveText('2');
  await expect(page.getByRole('status')).toContainText('controlled stop');
  await page.getByTestId('play-pause').click();
});
test('switching to lane closure retains speed and resumes fresh decisions', async ({ page }) => {
  const sessions: number[] = [];
  await page.route('**/api/jev', route => {
    sessions.push(route.request().postDataJSON().session);
    return route.fulfill({ json: mockedDecision() });
  });
  await page.goto('/');
  await page.getByTestId('play-pause').click();
  await expect(page.getByTestId('connection')).toContainText('Jev connected');
  await page.getByRole('button', { name: 'Simulation speed 2x' }).click();
  await page.getByLabel('Traffic scenario').selectOption('bottleneck');
  await expect(page.getByRole('button', { name: 'Simulation speed 2x' })).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => sessions.filter(id => id === 2).length).toBeGreaterThan(1);
  await expect(page.getByTestId('speed')).not.toHaveText('0km/h');
  await expect(page.getByTestId('connection')).toContainText('Jev connected');
  await expect.poll(async () => parseInt(await page.getByTestId('speed').innerText())).toBeGreaterThan(30);
  await page.screenshot({ path: 'test-results/marina.png' });
  await page.getByTestId('play-pause').click();
});
test.describe('opt-in real Jev', () => {
test.skip(process.env.JEV_BROWSER_LIVE !== '1', 'Opt-in real paid API calls; no route mocking in this test.');
test('real Jev browser driving integration', async ({ page }) => {
  await page.goto('/'); await page.getByTestId('play-pause').click(); await expect(page.getByTestId('connection')).toContainText('Jev connected', { timeout: 20000 }); await expect(page.getByTestId('decision-count')).not.toHaveText('0');
  await expect.poll(async () => Number((await page.getByTestId('speed').innerText()).replace(/[^0-9]/g, '')), { timeout: 20000 }).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Simulation speed 2x' }).click();
  await page.getByLabel('Traffic scenario').selectOption('bottleneck');
  await expect(page.getByTestId('connection')).toContainText('Jev connected', { timeout: 20000 });
  await expect.poll(async () => Number(await page.getByTestId('decision-count').innerText()), { timeout: 20000 }).toBeGreaterThanOrEqual(3);
  await expect(page.getByTestId('speed')).not.toHaveText('0km/h');
  await page.screenshot({ path: 'test-results/city-live-jev.png' });
  await page.getByTestId('play-pause').click();
});
});
