'use strict';

const path = require('path');

const CanvasCardLinkerPlugin = require(path.join(__dirname, '..', '..', 'main.js'));

// Builds a plugin instance without going through onload(), so tests can call the
// pure logic methods directly without a real Obsidian app/vault.
function createPlugin(settingsOverrides = {}) {
  const plugin = new CanvasCardLinkerPlugin({}, { id: 'canvas-card-linker' });
  plugin.settings = {
    plainLineMode: 'forward',
    respectDoubleArrows: true,
    ...settingsOverrides,
  };
  return plugin;
}

module.exports = { createPlugin };
