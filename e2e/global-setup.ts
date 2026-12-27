import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { ACCOUNT_FILE, BACKEND_DIR, SHOTS } from './helpers';

export default function globalSetup() {
  const out = execFileSync('php', ['artisan', 'e2e:account', 'create'], { cwd: BACKEND_DIR, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim().split('\n').pop() ?? '';
  writeFileSync(ACCOUNT_FILE, out);
  mkdirSync(SHOTS, { recursive: true });
  const parsed = JSON.parse(out) as { owner_id: number; tag: string };
  console.log(`[e2e] isolated tenant created: owner ${parsed.owner_id} (${parsed.tag})`);
}
