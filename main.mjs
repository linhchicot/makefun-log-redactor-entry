import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

// Character classes of the email pattern, as lookup tables.
const LOCAL = new Uint8Array(256);
const DOMAIN = new Uint8Array(256);
for (let c = 48; c <= 57; c++) LOCAL[c] = DOMAIN[c] = 1; // 0-9
for (let c = 65; c <= 90; c++) LOCAL[c] = DOMAIN[c] = 1; // A-Z
for (let c = 97; c <= 122; c++) LOCAL[c] = DOMAIN[c] = 1; // a-z
for (const ch of '._%+-') LOCAL[ch.charCodeAt(0)] = 1;
for (const ch of '.-') DOMAIN[ch.charCodeAt(0)] = 1;

// Equivalent to s.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g,
// '[EMAIL]'), but without the regex engine's backtracking over every word in
// the log: it jumps from '@' to '@' with indexOf. A match's local part is
// exactly the maximal run of local characters before its '@' (the run cannot
// cross an earlier '@' or an earlier match), and its domain ends at the
// rightmost '.' in the domain run that has at least two letters after it,
// which is where the greedy regex backtracks to. Verified against the regex
// on the practice file and on randomized fuzz inputs.
function emailPass(s) {
  const n = s.length;
  let parts = null;
  let cursor = 0;
  let search = 0;
  for (;;) {
    const at = s.indexOf('@', search);
    if (at < 0) break;
    let start = at;
    while (start > cursor && LOCAL[s.charCodeAt(start - 1)]) start--;
    if (start === at) {
      search = at + 1;
      continue;
    }
    let dEnd = at + 1;
    while (dEnd < n && DOMAIN[s.charCodeAt(dEnd)]) dEnd++;
    let end = -1;
    for (let dot = dEnd - 1; dot > at + 1; dot--) {
      if (s.charCodeAt(dot) !== 46) continue; // '.'
      let e = dot + 1;
      while (e < dEnd) {
        const c = s.charCodeAt(e);
        if ((c >= 65 && c <= 90) || (c >= 97 && c <= 122)) e++;
        else break;
      }
      if (e - dot >= 3) {
        end = e;
        break;
      }
    }
    if (end < 0) {
      search = at + 1;
      continue;
    }
    if (parts === null) parts = [];
    parts.push(s.slice(cursor, start), '[EMAIL]');
    cursor = end;
    search = end;
  }
  if (parts === null) return s;
  parts.push(s.slice(cursor));
  return parts.join('');
}

// latin1 maps bytes 1:1 to code points, so non-ASCII bytes pass through
// untouched and the ASCII-only patterns see exactly the same text (JS \b is
// ASCII-only) as on UTF-8-decoded input, without UTF-8 decode/encode cost.
// The three passes run in the brief's exact order: keys, emails, cards.
for (const name of readdirSync(inDir)) {
  if (!name.endsWith('.in')) continue;
  const keyed = readFileSync(inDir + '/' + name, 'latin1').replace(
    /(?:sk|pk|mfk)_[A-Za-z0-9_-]{12,}/g,
    '[KEY]',
  );
  const text = emailPass(keyed).replace(
    /\b\d{4}[- ]?\d{4}[- ]?\d{4}[- ]?\d{4}\b/g,
    '[CARD]',
  );
  writeFileSync(outDir + '/' + name.slice(0, -3) + '.out', text, 'latin1');
}
