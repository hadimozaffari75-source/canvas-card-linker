'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { createPlugin } = require('./helpers/create-plugin');
const { createFakeApp } = require('./helpers/fake-vault');

// End-to-end test of processCanvasInner (the real orchestration Obsidian invokes on the hotkey),
// not just the individual helper methods in isolation — to catch bugs in how the pieces are
// wired together, which unit tests of a single method can miss.
describe('processCanvasInner with a pinned (dot-prefixed) card', () => {
  test('does not create a note for a pinned card, and leaves the canvas file untouched', async () => {
    const canvas = {
      nodes: [{ id: 'card1', type: 'text', text: '. ایده جالب', x: 0, y: 0, width: 200, height: 100 }],
      edges: [],
    };
    const canvasContent = JSON.stringify(canvas, null, 2);
    const { app, filesByPath } = createFakeApp({ 'Board.canvas': canvasContent });
    const plugin = createPlugin({}, app);

    await plugin.processCanvasInner('Board.canvas', {});

    const mdFiles = [...filesByPath.keys()].filter((p) => p.endsWith('.md'));
    assert.deepEqual(mdFiles, []);

    const finalCanvasContent = await app.vault.read(app.vault.getAbstractFileByPath('Board.canvas'));
    assert.equal(finalCanvasContent, canvasContent);
  });

  test('a pinned card feeding a labeled arrow from an already-converted note records a quoted snippet', async () => {
    const canvas = {
      nodes: [
        { id: 'source', type: 'file', file: 'Source.md', x: 0, y: 0, width: 200, height: 100 },
        { id: 'pinned', type: 'text', text: '. ایده جالب', x: 300, y: 0, width: 200, height: 100 },
      ],
      edges: [{ id: 'e1', fromNode: 'source', toNode: 'pinned', label: 'ایده‌ها' }],
    };
    const canvasContent = JSON.stringify(canvas, null, 2);
    const { app, filesByPath } = createFakeApp({
      'Board.canvas': canvasContent,
      'Source.md': 'Source note',
    });
    const plugin = createPlugin({}, app);

    await plugin.processCanvasInner('Board.canvas', {});

    const mdFiles = [...filesByPath.keys()].filter((p) => p.endsWith('.md'));
    assert.deepEqual(mdFiles, ['Source.md']); // still no note created for the pinned card

    const sourceContent = await app.vault.read(app.vault.getAbstractFileByPath('Source.md'));
    assert.match(sourceContent, /ایده‌ها: «ایده جالب»/);
  });
});

// Regression test for the race automatic (debounced) processing can hit: a card is created and
// processed before the user has typed anything into it at all, including a pinning ".". If the
// plugin eagerly converts that still-empty card, it becomes a real note with a placeholder name
// before the "." marker ever exists — permanently defeating pinning for that card, since a
// file-type canvas node is never re-evaluated as a pinned text card again.
describe('processCanvasInner with a brand-new, still-empty card', () => {
  test('does not convert it yet, and tries again once real (pinned) text exists', async () => {
    const canvas = {
      nodes: [{ id: 'card1', type: 'text', text: '', x: 0, y: 0, width: 200, height: 100 }],
      edges: [],
    };
    const { app, filesByPath } = createFakeApp({ 'Board.canvas': JSON.stringify(canvas, null, 2) });
    const plugin = createPlugin({}, app);

    // Pass 1: automatic processing catches the card before anything was typed.
    await plugin.processCanvasInner('Board.canvas', {});
    assert.deepEqual([...filesByPath.keys()].filter((p) => p.endsWith('.md')), []);

    // Pass 2: the user has now typed the pin marker and real text.
    canvas.nodes[0].text = '. ایده جالب';
    await app.vault.modify(app.vault.getAbstractFileByPath('Board.canvas'), JSON.stringify(canvas, null, 2));
    await plugin.processCanvasInner('Board.canvas', {});

    // Still no note: the card is recognized as pinned now that it has real content.
    assert.deepEqual([...filesByPath.keys()].filter((p) => p.endsWith('.md')), []);
    const finalCanvas = JSON.parse(await app.vault.read(app.vault.getAbstractFileByPath('Board.canvas')));
    assert.equal(finalCanvas.nodes[0].type, 'text');
    assert.equal(finalCanvas.nodes[0].text, '. ایده جالب');
  });

  test('does not convert it yet, and converts normally once real (non-pinned) text exists', async () => {
    const canvas = {
      nodes: [{ id: 'card1', type: 'text', text: '   ', x: 0, y: 0, width: 200, height: 100 }],
      edges: [],
    };
    const { app, filesByPath } = createFakeApp({ 'Board.canvas': JSON.stringify(canvas, null, 2) });
    const plugin = createPlugin({}, app);

    await plugin.processCanvasInner('Board.canvas', {});
    assert.deepEqual([...filesByPath.keys()].filter((p) => p.endsWith('.md')), []);

    canvas.nodes[0].text = 'ایده جالب';
    await app.vault.modify(app.vault.getAbstractFileByPath('Board.canvas'), JSON.stringify(canvas, null, 2));
    await plugin.processCanvasInner('Board.canvas', {});

    const mdFiles = [...filesByPath.keys()].filter((p) => p.endsWith('.md'));
    assert.deepEqual(mdFiles, ['ایده جالب.md']);
  });
});
