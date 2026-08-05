'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { createPlugin } = require('./helpers/create-plugin');
const { createFakeApp } = require('./helpers/fake-vault');

// Regression test: a card processed while still empty (e.g. the canvas file hadn't caught up
// with what the user just typed yet) gets a fallback "Untitled card <id>" name. Once real text
// arrives on a later pass, the note must be renamed to match it — it must not get stuck with
// the fallback name forever.
describe('a note created from an empty card renames itself once real text arrives', () => {
  test('end to end: create with empty text, then fill in text, then resync', async () => {
    const { app } = createFakeApp({});
    const plugin = createPlugin({ syncTitleWithFirstLine: true }, app);
    const nodeMap = {};
    const titleMap = {};
    const usedNames = new Set();
    const canvasFile = { parent: null };
    const node = { id: 'card1', type: 'text', text: '' };

    // Pass 1: the card is still empty at the moment of processing.
    const created = await plugin.resolveTextNode(node, canvasFile, nodeMap, usedNames, titleMap);
    assert.equal(created.changed, true);
    assert.equal(node.file, 'Untitled card card1.md');
    assert.equal(titleMap.card1, 'Untitled card card1');

    // Pass 2: the user has now typed real content, and the plugin sees it as an update to the
    // already-converted card (the existingPath branch of resolveTextNode).
    node.text = 'ایده جالب';
    const updated = await plugin.resolveTextNode(node, canvasFile, nodeMap, usedNames, titleMap);
    assert.equal(updated.changed, true);
    assert.equal(node.file, 'Untitled card card1.md'); // not renamed yet — that's the next step

    const content = await app.vault.read(app.vault.getAbstractFileByPath(node.file));
    assert.equal(content, 'ایده جالب');

    // The sync-title pass (which runs right after, in the same processing cycle) must now
    // rename the file, since the content-derived title changed from the fallback.
    const renamed = await plugin.maybeRenameToMatchFirstLine(node, usedNames, titleMap);
    assert.equal(renamed, true);
    assert.equal(node.file, 'ایده جالب.md');
    assert.equal(titleMap.card1, 'ایده جالب');
  });

  test('a normally-created note (real text from the start) is not affected', async () => {
    const { app } = createFakeApp({});
    const plugin = createPlugin({ syncTitleWithFirstLine: true }, app);
    const nodeMap = {};
    const titleMap = {};
    const usedNames = new Set();
    const canvasFile = { parent: null };
    const node = { id: 'card2', type: 'text', text: 'Main claim' };

    await plugin.resolveTextNode(node, canvasFile, nodeMap, usedNames, titleMap);
    assert.equal(node.file, 'Main claim.md');
    assert.equal(titleMap.card2, 'Main claim');

    // Re-processing without any content change must not rename anything.
    const renamed = await plugin.maybeRenameToMatchFirstLine(node, usedNames, titleMap);
    assert.equal(renamed, false);
    assert.equal(node.file, 'Main claim.md');
  });

  test('when syncTitleWithFirstLine is off, no titleMap is threaded through and nothing breaks', async () => {
    const { app } = createFakeApp({});
    const plugin = createPlugin({ syncTitleWithFirstLine: false }, app);
    const nodeMap = {};
    const usedNames = new Set();
    const canvasFile = { parent: null };
    const node = { id: 'card3', type: 'text', text: '' };

    const result = await plugin.resolveTextNode(node, canvasFile, nodeMap, usedNames, null);
    assert.equal(result.changed, true);
    assert.equal(node.file, 'Untitled card card3.md');
  });
});
