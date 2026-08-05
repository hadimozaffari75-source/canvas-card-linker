'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { createPlugin } = require('./helpers/create-plugin');
const { createFakeApp } = require('./helpers/fake-vault');

// Regression tests for the bug where a manual rename of a note (via Obsidian's file explorer)
// got silently reverted on the next canvas processing pass, because the plugin used to force
// the file name to match the content's first line on every single pass — even when the first
// line had not changed since the file was created.

describe('maybeRenameToMatchFirstLine', () => {
  test('the first time a node is seen, it records a baseline without renaming', async () => {
    const { app } = createFakeApp({ 'Idea one.md': 'Idea one\nbody text' });
    const plugin = createPlugin({}, app);
    const titleMap = {};
    const node = { id: 'n1', file: 'Idea one.md' };
    const usedNames = new Set(['idea one.md']);

    const renamed = await plugin.maybeRenameToMatchFirstLine(node, usedNames, titleMap);

    assert.equal(renamed, false);
    assert.equal(node.file, 'Idea one.md');
    assert.equal(titleMap.n1, 'Idea one');
  });

  test('renames the file when the first line changed since the last known state', async () => {
    const { app } = createFakeApp({ 'Idea one.md': 'Idea one changed\nbody text' });
    const plugin = createPlugin({}, app);
    const titleMap = { n1: 'Idea one' }; // baseline recorded on an earlier pass
    const node = { id: 'n1', file: 'Idea one.md' };
    const usedNames = new Set(['idea one.md']);

    const renamed = await plugin.maybeRenameToMatchFirstLine(node, usedNames, titleMap);

    assert.equal(renamed, true);
    assert.equal(node.file, 'Idea one changed.md');
    assert.equal(titleMap.n1, 'Idea one changed');
  });

  test('does not fight a manual rename when the first line has not changed', async () => {
    // Content's first line is still "Idea one" (unchanged since the baseline), but the file
    // itself was renamed by hand to something else — that must be respected.
    const { app, renameLog } = createFakeApp({ 'My custom name.md': 'Idea one\nbody text' });
    const plugin = createPlugin({}, app);
    const titleMap = { n1: 'Idea one' };
    const node = { id: 'n1', file: 'My custom name.md' };
    const usedNames = new Set(['my custom name.md']);

    const renamed = await plugin.maybeRenameToMatchFirstLine(node, usedNames, titleMap);

    assert.equal(renamed, false);
    assert.equal(node.file, 'My custom name.md');
    assert.equal(titleMap.n1, 'Idea one');
    assert.deepEqual(renameLog, []);
  });

  test('editing the first line after a respected manual rename resyncs to the new title', async () => {
    const { app } = createFakeApp({ 'My custom name.md': 'Brand new first line\nbody text' });
    const plugin = createPlugin({}, app);
    const titleMap = { n1: 'Idea one' }; // last content-derived title, from before the manual rename
    const node = { id: 'n1', file: 'My custom name.md' };
    const usedNames = new Set(['my custom name.md']);

    const renamed = await plugin.maybeRenameToMatchFirstLine(node, usedNames, titleMap);

    assert.equal(renamed, true);
    assert.equal(node.file, 'Brand new first line.md');
    assert.equal(titleMap.n1, 'Brand new first line');
  });

  test('a non-markdown or missing file is left alone', async () => {
    const { app } = createFakeApp({});
    const plugin = createPlugin({}, app);
    const titleMap = {};
    const node = { id: 'n1', file: 'missing.md' };

    const renamed = await plugin.maybeRenameToMatchFirstLine(node, new Set(), titleMap);

    assert.equal(renamed, false);
    assert.equal(titleMap.n1, undefined);
  });

  test('empty content produces no title and is left alone', async () => {
    const { app } = createFakeApp({ 'Idea one.md': '' });
    const plugin = createPlugin({}, app);
    const titleMap = { n1: 'Idea one' };
    const node = { id: 'n1', file: 'Idea one.md' };

    const renamed = await plugin.maybeRenameToMatchFirstLine(node, new Set(['idea one.md']), titleMap);

    assert.equal(renamed, false);
    assert.equal(node.file, 'Idea one.md');
  });

  test('a note stuck with the fallback name heals itself even with no recorded baseline', async () => {
    // Simulates a note converted before title tracking existed (e.g. under an older plugin
    // version): it kept its "Untitled card …" placeholder name even though real content was
    // written into it later, and titleMap has never seen this node id before.
    const plugin0 = createPlugin({}, createFakeApp({}).app);
    const fallbackName = plugin0.fallbackCardTitle('abcdef123456');

    const { app } = createFakeApp({ [`${fallbackName}.md`]: 'ایده جالب\nبدنه' });
    const plugin = createPlugin({}, app);
    const titleMap = {};
    const node = { id: 'abcdef123456', file: `${fallbackName}.md` };
    const usedNames = new Set([`${fallbackName.toLowerCase()}.md`]);

    const renamed = await plugin.maybeRenameToMatchFirstLine(node, usedNames, titleMap);

    assert.equal(renamed, true);
    assert.equal(node.file, 'ایده جالب.md');
    assert.equal(titleMap['abcdef123456'], 'ایده جالب');
  });

});

describe('isFallbackTitle', () => {
  const plugin = createPlugin();

  test('matches our own placeholder pattern', () => {
    assert.equal(plugin.isFallbackTitle(plugin.fallbackCardTitle('abcdef123456')), true);
  });

  test('does not match an ordinary title', () => {
    assert.equal(plugin.isFallbackTitle('Idea one'), false);
  });

  test('does not match a title that merely contains the phrase elsewhere', () => {
    assert.equal(plugin.isFallbackTitle('My Untitled card game notes'), false);
  });
});
