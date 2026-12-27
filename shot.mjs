import { chromium } from 'playwright';
const b = await chromium.launch();
for (const [path, name, vw, vh] of [
  ['/register/scale', 'register', 1440, 1000],
  ['/login', 'login-mobile', 430, 950],
]) {
  const p = await b.newPage({ viewport: { width: vw, height: vh } });
  await p.goto(`http://localhost:5199${path}`, { waitUntil: 'networkidle' });
  await p.screenshot({ path: `${name}.png`, fullPage: true });
  await p.close();
}
await b.close();
