import { test as base, expect } from '@playwright/test';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

// Optional test-only HTTP relay for environments that allow browser execution but
// restrict its sockets. An external authorized HTTP client must deliver responses.
// Nothing is synthesized here; normal CI/browser runs use ordinary networking.
export const test = base.extend({
  context: async ({ context }, runTest) => {
    const directory = process.env.PLAYWRIGHT_FILE_RELAY;
    if (directory) {
      await mkdir(directory, { recursive: true });
      let sequence = 0;
      await context.route('**/*', async route => {
        const request = route.request();
        // An opt-in artifact check loads the unmodified production HTML/chunks
        // from disk; API requests still go to the real running server via relay.
        if (process.env.PLAYWRIGHT_PRODUCTION_ARTIFACTS && request.method() === 'GET') {
          const path = decodeURIComponent(new URL(request.url()).pathname);
          const relative = path === '/' ? '.next/server/app/index.html' : path.startsWith('/_next/static/') ? `.next/static/${path.slice('/_next/static/'.length)}` : path.startsWith('/models/') ? `public${path}` : null;
          if (relative) {
            const file = resolve(process.cwd(), relative);
            const allowedRoot = path === '/' ? resolve(process.cwd(), '.next/server/app') : path.startsWith('/models/') ? resolve(process.cwd(), 'public/models') : resolve(process.cwd(), '.next/static');
            if (!file.startsWith(`${allowedRoot}/`)) throw new Error('Invalid artifact path');
            const body = await readFile(file);
            const contentType = path === '/' ? 'text/html' : path.endsWith('.js') ? 'application/javascript' : path.endsWith('.css') ? 'text/css' : path.endsWith('.glb') ? 'model/gltf-binary' : 'application/octet-stream';
            await route.fulfill({ status: 200, contentType, body });
            return;
          }
        }
        const id = `${process.pid}-${++sequence}`;
        const payload = { id, url: request.url(), method: request.method(), headers: request.headers(), body: request.postData() };
        await writeFile(join(directory, `${id}.pending`), JSON.stringify(payload));
        await rename(join(directory, `${id}.pending`), join(directory, `${id}.request.json`));
        const deadline = Date.now() + 45000;
        while (Date.now() < deadline && !request.frame().page().isClosed()) {
          let response: { status: number; headers: Record<string, string>; bodyPath: string };
          try { response = JSON.parse(await readFile(join(directory, `${id}.response.json`), 'utf8')); }
          catch (error) {
            if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
            await new Promise(resolve => setTimeout(resolve, 30));
            continue;
          }
          try { await route.fulfill({ status: response.status, headers: response.headers, body: await readFile(response.bodyPath) }); }
          catch { /* Navigation cancellation or context disposal invalidates the request. */ }
          return;
        }
        await route.abort('timedout').catch(() => {});
      });
    }
    await runTest(context);
  },
});
export { expect };
