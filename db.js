'use strict';
// Tiny persistence layer: the whole world lives in one JSON file.
const fs = require('fs');
const path = require('path');

const DIR = path.join(__dirname, 'data');
// LORD_DATA lets the test suite point at a throwaway world instead of the live one
const FILE = process.env.LORD_DATA || path.join(DIR, 'world.json');

const W = { players: {}, news: [] };
try {
  fs.mkdirSync(DIR, { recursive: true });
  Object.assign(W, JSON.parse(fs.readFileSync(FILE, 'utf8')));
  fs.chmodSync(FILE, 0o600); // holds scrypt hashes and salts: owner-read only
} catch (e) { /* first start: empty world */ }

let timer = null;

function flush() {
  clearTimeout(timer);
  timer = null;
  try {
    // created 0600 before the rename, so the world is never briefly world-readable
    fs.writeFileSync(FILE + '.tmp', JSON.stringify(W), { mode: 0o600 });
    fs.renameSync(FILE + '.tmp', FILE);
  } catch (e) {
    console.error('save failed:', e.message);
  }
}

// Debounced: many game actions call save(), the disk is written at most once a second.
function save() {
  if (!timer) timer = setTimeout(flush, 1000);
}

process.on('exit', () => { if (timer) flush(); });

module.exports = { W, save, flush };
