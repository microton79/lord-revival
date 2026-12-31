'use strict';
// Point the persistence layer at a throwaway world file so a test run never
// creates accounts (or changes stats) inside data/world.json.
const path = require('path');
const fs = require('fs');

module.exports = function useTmpWorld(name) {
  const file = path.join(__dirname, '..', 'data', '.tmp-world-' + (name || 'test') + '.json');
  process.env.LORD_DATA = file;
  try { fs.unlinkSync(file); } catch (e) { /* fresh anyway */ }
  const rm = () => { try { fs.unlinkSync(file); } catch (e) {} };
  process.on('exit', rm);
  return file;
};
