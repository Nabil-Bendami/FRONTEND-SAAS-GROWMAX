import { execFileSync } from 'node:child_process';
import { existsSync, unlinkSync } from 'node:fs';
import { ACCOUNT_FILE, BACKEND_DIR, account } from './helpers';

export default function globalTeardown() {
  if (!existsSync(ACCOUNT_FILE)) return;
  const { owner_id } = account();
  if (process.env.E2E_KEEP_ACCOUNT) { console.log(`[e2e] keeping tenant ${owner_id}`); return; }
  execFileSync('php', ['artisan', 'e2e:account', 'delete', `--owner=${owner_id}`], { cwd: BACKEND_DIR, stdio: ['ignore', 'pipe', 'ignore'] });
  unlinkSync(ACCOUNT_FILE);
  console.log(`[e2e] tenant ${owner_id} deleted`);
}
