'use strict';

/*
 * Minimal stand-in for the real `obsidian` module, used only so main.js can be
 * require()'d outside the Obsidian app for unit testing. Not a functional
 * re-implementation — just enough surface for the plugin to load and for the
 * pure logic methods to run.
 */

class Component {}

class Plugin extends Component {
  constructor(app, manifest) {
    super();
    this.app = app;
    this.manifest = manifest;
  }
  addCommand() {}
  addRibbonIcon() { return {}; }
  addSettingTab() {}
  registerEvent() {}
  loadData() { return Promise.resolve({}); }
  saveData() { return Promise.resolve(); }
}

class PluginSettingTab {
  constructor(app, plugin) {
    this.app = app;
    this.plugin = plugin;
  }
}

class Setting {
  constructor(containerEl) {
    this.containerEl = containerEl;
  }
  setName() { return this; }
  setDesc() { return this; }
  setHeading() { return this; }
  addToggle(cb) { cb({ setValue() { return this; }, onChange() { return this; } }); return this; }
  addText(cb) { cb({ setValue() { return this; }, setPlaceholder() { return this; }, onChange() { return this; } }); return this; }
  addDropdown(cb) { cb({ addOption() { return this; }, setValue() { return this; }, onChange() { return this; } }); return this; }
}

// Exported as a real class (not just a marker) so test helpers can build fake
// vault files that pass main.js's `instanceof TFile` checks.
class TFile {}

class Notice {
  constructor(message) {
    this.message = message;
  }
}

class Menu {
  addItem(cb) { cb({ setTitle() { return this; }, setIcon() { return this; }, setDisabled() { return this; }, onClick() { return this; } }); return this; }
  addSeparator() { return this; }
  showAtMouseEvent() {}
}

function normalizePath(p) {
  return String(p)
    .replace(/\\/g, '/')
    .replace(/\/{2,}/g, '/')
    .replace(/^\/+/, '')
    .replace(/\/+$/, '');
}

module.exports = { Plugin, PluginSettingTab, Setting, TFile, normalizePath, Notice, Menu };
