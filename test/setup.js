'use strict';

// Preloaded via `node --require ./test/setup.js`. Redirects require('obsidian') to the
// local mock so main.js can be loaded in plain Node for unit testing.
const Module = require('module');
const path = require('path');

const mockPath = path.join(__dirname, 'mocks', 'obsidian.js');
const originalResolveFilename = Module._resolveFilename;

Module._resolveFilename = function (request, ...rest) {
  if (request === 'obsidian') return mockPath;
  return originalResolveFilename.call(this, request, ...rest);
};
