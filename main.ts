// Top-10 word frequency: least CPU wins.
// Words of up to 12 letters are packed exactly into two base-32 integers
// (six letters each, digits 1..26), so equality is two integer compares.
// Longer words go to a second table keyed by a 32-bit hash plus length,
// with an exact native byte comparison before any count is merged, so
// hash collisions can never merge different words. Both tables are
// open-addressing with linear probing and grow at 70% load.
const fs = require('fs');

const inDir = process.argv[2] || '/input';
const outDir = process.argv[3] || '/output';
const names = fs.readdirSync(inDir);
let id = '';
for (const name of names) {
  if (name.endsWith('.in')) { id = name.slice(0, -3); break; }
}
const buf = fs.readFileSync(inDir + '/' + id + '.in');
const n = buf.length;

// Short-word table (<= 12 letters, exact packed keys).
let cap = 16384;
while (cap < n / 16 && cap < 524288) cap *= 2;
let mask = cap - 1;
let used = 0;
let k1s = new Int32Array(cap);
let k2s = new Int32Array(cap);
let counts = new Int32Array(cap);
let starts = new Int32Array(cap);
let hashes = new Int32Array(cap);
let slots = new Int32Array(cap);

// Long-word table (> 12 letters, hash + exact compare), allocated lazily
// on the first long word so short-word tests never pay for it.
let lcap = 4096;
let lmask = lcap - 1;
let lused = 0;
let lstarts = null;
let llens = null;
let lcounts = null;
let lhashes = null;
let lslots = null;

let i = 0;
while (i < n) {
  let c = buf[i];
  if (c < 97 || c > 122) { i++; continue; }
  const st = i;
  let k1 = 0;
  let k2 = 0;
  let len = 0;
  let h = 0;
  while (i < n) {
    c = buf[i];
    if (c < 97 || c > 122) break;
    h = ((h << 5) + h) ^ c;
    if (len < 6) k1 = (k1 << 5) + (c - 96);
    else if (len < 12) k2 = (k2 << 5) + (c - 96);
    len++;
    i++;
  }
  if (len <= 12) {
    if (used * 10 > cap * 7) {
      const o1 = k1s, o2 = k2s, oc = counts, os = starts, oh = hashes;
      cap *= 2;
      mask = cap - 1;
      k1s = new Int32Array(cap);
      k2s = new Int32Array(cap);
      counts = new Int32Array(cap);
      starts = new Int32Array(cap);
      hashes = new Int32Array(cap);
      slots = new Int32Array(cap);
      let u = 0;
      for (let k = 0; k < o1.length; k++) {
        if (!oc[k]) continue;
        let p = (oh[k] ^ (oh[k] >>> 16)) & mask;
        while (counts[p]) p = (p + 1) & mask;
        k1s[p] = o1[k];
        k2s[p] = o2[k];
        counts[p] = oc[k];
        starts[p] = os[k];
        hashes[p] = oh[k];
        slots[u++] = p;
      }
    }
    let p = (h ^ (h >>> 16)) & mask;
    for (;;) {
      if (!counts[p]) {
        k1s[p] = k1;
        k2s[p] = k2;
        counts[p] = 1;
        starts[p] = st;
        hashes[p] = h;
        slots[used++] = p;
        break;
      }
      if (k1s[p] === k1 && k2s[p] === k2) { counts[p]++; break; }
      p = (p + 1) & mask;
    }
  } else {
    if (lstarts === null) {
      lstarts = new Int32Array(lcap).fill(-1);
      llens = new Int32Array(lcap);
      lcounts = new Int32Array(lcap);
      lhashes = new Int32Array(lcap);
      lslots = new Int32Array(lcap);
    }
    if (lused * 10 > lcap * 7) {
      const os = lstarts, ol = llens, oc = lcounts, oh = lhashes;
      lcap *= 2;
      lmask = lcap - 1;
      lstarts = new Int32Array(lcap).fill(-1);
      llens = new Int32Array(lcap);
      lcounts = new Int32Array(lcap);
      lhashes = new Int32Array(lcap);
      lslots = new Int32Array(lcap);
      let u = 0;
      for (let k = 0; k < os.length; k++) {
        if (os[k] < 0) continue;
        let p = (oh[k] ^ (oh[k] >>> 16)) & lmask;
        while (lstarts[p] >= 0) p = (p + 1) & lmask;
        lstarts[p] = os[k];
        llens[p] = ol[k];
        lcounts[p] = oc[k];
        lhashes[p] = oh[k];
        lslots[u++] = p;
      }
    }
    let p = (h ^ (h >>> 16)) & lmask;
    for (;;) {
      const s0 = lstarts[p];
      if (s0 < 0) {
        lstarts[p] = st;
        llens[p] = len;
        lcounts[p] = 1;
        lhashes[p] = h;
        lslots[lused++] = p;
        break;
      }
      if (lhashes[p] === h && llens[p] === len &&
          buf.compare(buf, st, st + len, s0, s0 + len) === 0) {
        lcounts[p]++;
        break;
      }
      p = (p + 1) & lmask;
    }
  }
}

// Byte-order comparison of two words in the buffer (prefix word first).
function cmpWord(s1, l1, s2, l2) {
  const m = l1 < l2 ? l1 : l2;
  for (let k = 0; k < m; k++) {
    const d = buf[s1 + k] - buf[s2 + k];
    if (d) return d;
  }
  return l1 - l2;
}

// Threshold count: the 10th highest count (0 when fewer than 10 distinct).
// Only entries at or above it can reach the answer, so the lexicographic
// work below runs on that small candidate set, not on every distinct word.
const topC = [];
for (let u = 0; u < used; u++) {
  const c = counts[slots[u]];
  if (topC.length === 10 && c <= topC[9]) continue;
  let j = topC.length < 10 ? topC.length : 9;
  while (j > 0 && topC[j - 1] < c) { topC[j] = topC[j - 1]; j--; }
  topC[j] = c;
}
for (let u = 0; u < lused; u++) {
  const c = lcounts[lslots[u]];
  if (topC.length === 10 && c <= topC[9]) continue;
  let j = topC.length < 10 ? topC.length : 9;
  while (j > 0 && topC[j - 1] < c) { topC[j] = topC[j - 1]; j--; }
  topC[j] = c;
}
const threshold = used + lused <= 10 ? 0 : topC[9];

// Length of a packed short word, from the magnitude of its base-32 halves
// (digits are 1..26, so the leading digit is never zero).
function packedLen(k1, k2) {
  if (k2) {
    return 6 + (k2 < 32 ? 1 : k2 < 1024 ? 2 : k2 < 32768 ? 3 :
      k2 < 1048576 ? 4 : k2 < 33554432 ? 5 : 6);
  }
  return k1 < 32 ? 1 : k1 < 1024 ? 2 : k1 < 32768 ? 3 :
    k1 < 1048576 ? 4 : k1 < 33554432 ? 5 : 6;
}

// Bounded top 10: count descending, then word ascending in byte order.
const top = [];
function consider(s, l, c) {
  if (top.length === 10) {
    const last = top[9];
    if (c < last[2]) return;
    if (c === last[2] && cmpWord(s, l, last[0], last[1]) > 0) return;
  }
  let j = top.length < 10 ? top.length : 9;
  while (j > 0) {
    const e = top[j - 1];
    if (e[2] > c) break;
    if (e[2] === c && cmpWord(e[0], e[1], s, l) < 0) break;
    top[j] = e;
    j--;
  }
  top[j] = [s, l, c];
}
for (let u = 0; u < used; u++) {
  const p = slots[u];
  const c = counts[p];
  if (c >= threshold) consider(starts[p], packedLen(k1s[p], k2s[p]), c);
}
for (let u = 0; u < lused; u++) {
  const p = lslots[u];
  const c = lcounts[p];
  if (c >= threshold) consider(lstarts[p], llens[p], c);
}

let out = '';
for (const e of top) {
  out += buf.toString('latin1', e[0], e[0] + e[1]) + ' ' + e[2] + '\n';
}
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(outDir + '/' + id + '.out', out);
