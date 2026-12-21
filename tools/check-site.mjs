#!/usr/bin/env node
/*
 * Checks that every local file the site links to exists, with the exact same
 * upper/lower case. GitHub Pages runs on Linux, where "Logo.png" and "logo.png"
 * are different files, so a path that works on Windows or macOS can 404 online.
 *
 * Usage (from the repository root):  node tools/check-site.mjs
 * Exits with code 1 and lists the broken references if any are found.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

// Checks the repository, or another copy of the site given as the first argument
const ROOT = process.argv[2] ? resolve(process.argv[2]) : resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SKIP_DIRS = new Set(['.git', 'node_modules', 'apk-build', '.github', '.claude', 'tools', 'flutter_app', 'qa-platform']);
const PAGE_EXT = /\.(html?|css)$/i;

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, out);
    else if (PAGE_EXT.test(name)) out.push(full);
  }
  return out;
}

/* Exact-case existence check: compare each path segment with the real directory listing */
const listings = new Map();
function existsExact(absPath) {
  const rel = relative(ROOT, absPath);
  if (rel.startsWith('..')) return { ok: false, reason: 'points outside the site' };
  let cur = ROOT;
  for (const part of rel.split(sep).filter(Boolean)) {
    if (!listings.has(cur)) {
      try {
        listings.set(cur, readdirSync(cur));
      } catch {
        return { ok: false, reason: 'missing' };
      }
    }
    const names = listings.get(cur);
    if (!names.includes(part)) {
      const near = names.find((n) => n.toLowerCase() === part.toLowerCase());
      return { ok: false, reason: near ? `wrong case (file is "${near}")` : 'missing' };
    }
    cur = join(cur, part);
  }
  return { ok: true };
}

const ATTR = /\b(?:src|href|data-full|poster|srcset)\s*=\s*("([^"]*)"|'([^']*)')/gi;
const CSS_URL = /url\(\s*(['"]?)([^'")]+)\1\s*\)/gi;

function refsIn(file, text) {
  const refs = [];
  if (/\.html?$/i.test(file)) {
    text = text.replace(/<!--[\s\S]*?-->/g, ''); // commented-out markup is never requested
    for (const m of text.matchAll(ATTR)) {
      const val = m[2] ?? m[3] ?? '';
      if (/srcset/i.test(m[0])) val.split(',').forEach((p) => refs.push(p.trim().split(/\s+/)[0]));
      else refs.push(val);
    }
    for (const m of text.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)) {
      for (const u of m[1].matchAll(CSS_URL)) refs.push(u[2]);
    }
  } else {
    for (const m of text.matchAll(CSS_URL)) refs.push(m[2]);
  }
  return refs;
}

const problems = [];
let checked = 0;
for (const file of walk(ROOT)) {
  const text = readFileSync(file, 'utf8');
  for (let ref of refsIn(file, text)) {
    ref = ref.trim();
    if (!ref || /^(?:[a-z][a-z0-9+.-]*:|\/\/|#|\{|\$)/i.test(ref)) continue; // external, data:, mailto:, anchors
    if (ref.startsWith('/')) {
      problems.push(`${relative(ROOT, file)}: "${ref}" starts with "/" and breaks on a GitHub Pages project site; use a relative path`);
      continue;
    }
    const clean = decodeURI(ref.split('#')[0].split('?')[0]);
    if (!clean) continue;
    const target = resolve(dirname(file), clean);
    const res = existsExact(target);
    checked++;
    if (!res.ok) problems.push(`${relative(ROOT, file)}: "${ref}" ${res.reason}`);
  }
}

if (problems.length) {
  console.error(`Found ${problems.length} broken reference(s) out of ${checked}:\n`);
  problems.forEach((p) => console.error('  - ' + p));
  process.exit(1);
}
console.log(`All ${checked} local references resolve with the exact file-name case.`);
