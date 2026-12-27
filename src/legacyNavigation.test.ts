import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? sourceFiles(path) : /\.(?:ts|tsx)$/.test(entry.name) && !entry.name.endsWith('.test.ts') ? [path] : [];
  });
}

describe('Seller navigation', () => {
  it('does not render CTAs from backend legacy management URLs', () => {
    const source = sourceFiles('src').map((file) => readFileSync(file, 'utf8')).join('\n');
    expect(source).not.toMatch(/href=\{[^}]*\b(?:manage_url|billing_url|inbox_url|templates_url|template_create_url)\b/);
    expect(source).not.toMatch(/<a[^>]+href=["'{][^>]*\/admin\//);
  });
});
