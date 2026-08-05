'use strict';

const path = require('path');

const CanvasCardLinkerPlugin = require(path.join(__dirname, '..', '..', 'main.js'));

// Mirrors main.js's DEFAULT_SETTINGS (not exported from there), so processCanvasInner and
// friends see every key they read, not just the ones an individual test cares about. Keep this
// in sync with DEFAULT_SETTINGS if that shape changes.
const DEFAULT_SETTINGS = {
  newNotesFolder: '',
  autoConvertCards: false,
  autoProcessLinks: false,
  debounceMs: 2000,
  includeUnlabeledEdges: true,
  syncTitleWithFirstLine: true,
  linksHeading: '',
  plainLineMode: 'forward',
  respectDoubleArrows: true,
  addGroupTag: false,
  nodeFileMap: {},
  titleSyncMap: {},
};

// Builds a plugin instance without going through onload(), so tests can call the
// pure logic methods directly without a real Obsidian app/vault. Pass a fake `app`
// (see fake-vault.js) for methods that touch this.app.
function createPlugin(settingsOverrides = {}, app = {}) {
  const plugin = new CanvasCardLinkerPlugin(app, { id: 'canvas-card-linker' });
  plugin.settings = {
    ...DEFAULT_SETTINGS,
    nodeFileMap: {},
    titleSyncMap: {},
    ...settingsOverrides,
  };
  // Normally set up in onload(), which tests bypass to avoid touching the real Obsidian API.
  plugin.debounceTimers = new Map();
  plugin.lastWrittenCanvasContent = new Map();
  plugin.processingPaths = new Set();
  return plugin;
}

module.exports = { createPlugin };
