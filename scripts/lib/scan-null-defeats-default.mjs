/**
 * A NULL that is sent defeats a DEFAULT (2026-12-17).
 *
 * `p_as_of date DEFAULT CURRENT_DATE` answers an argument that is LEFT OUT. The
 * admin sent `p_as_of: asOf || null`, and the aging report counted every
 * invoice against NULL: all age buckets 0, "As of —", beside a right total.
 *
 * This finds the shape, everywhere: a browser call that sends `<value> || null`
 * (or `?? null`) for a parameter whose function gives it a default other than
 * NULL, where the function's body never asks whether it is NULL.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

/** The text between an opening bracket at `open` and its partner. */
function balanced(src, open, a = '(', b = ')') {
  let depth = 0, quote = null;
  for (let i = open; i < src.length; i++) {
    const c = src[i];
    if (quote) { if (c === quote) quote = null; continue; }
    if (c === "'" || c === '"' || c === '`') { quote = c; continue; }
    if (c === a) depth++;
    else if (c === b && --depth === 0) return src.slice(open + 1, i);
  }
  return null;
}

/** Split an argument list on the commas that are not inside brackets or quotes. */
function splitArgs(list) {
  const out = []; let depth = 0, quote = null, at = 0;
  for (let i = 0; i < list.length; i++) {
    const c = list[i];
    if (quote) { if (c === quote) quote = null; continue; }
    if (c === "'") quote = c;
    else if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') depth--;
    else if (c === ',' && depth === 0) { out.push(list.slice(at, i)); at = i + 1; }
  }
  out.push(list.slice(at));
  return out.map((s) => s.trim()).filter(Boolean);
}

/** Every function's parameters as the LAST migration that defines them says: name → param → { def, asked }. */
export function functionDefaults(root) {
  const dir = join(root, 'supabase/migrations');
  const fns = new Map();
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
    const sql = readFileSync(join(dir, file), 'utf8');
    const re = /CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+(?:public\.)?"?(\w+)"?\s*\(/gi;
    for (let m; (m = re.exec(sql));) {
      const open = m.index + m[0].length - 1;
      const args = balanced(sql, open);
      if (args === null) continue;
      const rest = sql.slice(open + args.length + 2);
      const tag = /AS\s+(\$\w*\$)/i.exec(rest);
      if (!tag) continue;
      const start = tag.index + tag[0].length;
      const end = rest.indexOf(tag[1], start);
      const body = end < 0 ? '' : rest.slice(start, end);
      const params = new Map();
      for (const arg of splitArgs(args)) {
        const a = /^(?:IN\s+|INOUT\s+)?"?(\w+)"?\s+[\s\S]*?(?:\bDEFAULT\b|=)\s*([\s\S]+)$/i.exec(arg);
        const name = a ? a[1] : /^(?:IN\s+|INOUT\s+)?"?(\w+)"?/i.exec(arg)?.[1];
        if (!name) continue;
        const asked = new RegExp(`COALESCE\\(\\s*${name}\\b|\\b${name}\\s+IS\\s+(?:NOT\\s+)?NULL|NULLIF\\(\\s*${name}\\b`, 'i').test(body);
        params.set(name, { def: a ? a[2].trim() : null, asked });
      }
      fns.set(m[1], { file, params });
    }
  }
  return fns;
}

const walk = (dir) => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f);
  if (statSync(p).isDirectory()) return f === '__tests__' || f === 'node_modules' ? [] : walk(p);
  return /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f) ? [p] : [];
});

/** Every `p: value || null` a browser call sends: [{ file, fn, param }]. */
export function nullsSent(root) {
  const out = [];
  for (const file of walk(join(root, 'src'))) {
    const src = readFileSync(file, 'utf8');
    const re = /\.rpc\(\s*['"`](\w+)['"`](?:\s+as\s+\w+)?\s*,\s*\{/g;
    for (let m; (m = re.exec(src));) {
      const obj = balanced(src, m.index + m[0].length - 1, '{', '}');
      if (obj === null) continue;
      for (const p of obj.matchAll(/\b(\w+):\s*[^,\n{}]*?(?:\|\||\?\?)\s*null\b/g)) {
        out.push({ file: file.slice(root.length + 1), fn: m[1], param: p[1] });
      }
    }
  }
  return out;
}

const isNull = (def) => /^NULL\b/i.test(def);

/** The calls whose NULL lands where the function expected its default. */
export function nullDefeatsDefault(root) {
  const fns = functionDefaults(root);
  return nullsSent(root).flatMap(({ file, fn, param }) => {
    const p = fns.get(fn)?.params.get(param);
    return p && p.def !== null && !isNull(p.def) && !p.asked ? [`${file}: ${fn}(${param} DEFAULT ${p.def.slice(0, 40)})`] : [];
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const root = process.cwd();
  const sent = nullsSent(root);
  const found = nullDefeatsDefault(root);
  console.log(`${sent.length} nulls sent, ${functionDefaults(root).size} functions, ${found.length} that defeat a default`);
  for (const f of found) console.log('  ' + f);
}
