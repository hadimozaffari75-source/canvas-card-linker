'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { createPlugin } = require('./helpers/create-plugin');

// A base edge as Obsidian would store it, before any per-test overrides.
function edge(overrides = {}) {
  return { fromNode: 'A', toNode: 'B', ...overrides };
}

describe('edgeDirections: ordinary arrow (toEnd defaults to "arrow")', () => {
  test('an edge with no explicit ends links from source to target', () => {
    const plugin = createPlugin();
    assert.deepEqual(plugin.edgeDirections(edge()), [['A', 'B']]);
  });

  test('fromEnd: "none", toEnd: "arrow" is equivalent to the default', () => {
    const plugin = createPlugin();
    const pairs = plugin.edgeDirections(edge({ fromEnd: 'none', toEnd: 'arrow' }));
    assert.deepEqual(pairs, [['A', 'B']]);
  });
});

describe('edgeDirections: reversed arrowhead (head only on the "from" end)', () => {
  test('links in the direction the arrowhead points, not the direction it was drawn', () => {
    const plugin = createPlugin();
    const pairs = plugin.edgeDirections(edge({ fromEnd: 'arrow', toEnd: 'none' }));
    assert.deepEqual(pairs, [['B', 'A']]);
  });
});

describe('edgeDirections: double-headed arrow', () => {
  test('links both notes when respectDoubleArrows is on', () => {
    const plugin = createPlugin({ respectDoubleArrows: true });
    const pairs = plugin.edgeDirections(edge({ fromEnd: 'arrow', toEnd: 'arrow' }));
    assert.deepEqual(pairs, [
      ['A', 'B'],
      ['B', 'A'],
    ]);
  });

  test('links only in the drawing direction when respectDoubleArrows is off', () => {
    const plugin = createPlugin({ respectDoubleArrows: false });
    const pairs = plugin.edgeDirections(edge({ fromEnd: 'arrow', toEnd: 'arrow' }));
    assert.deepEqual(pairs, [['A', 'B']]);
  });
});

describe('edgeDirections: plain line (no arrowhead on either end)', () => {
  test('plainLineMode "forward" links only in the drawing direction', () => {
    const plugin = createPlugin({ plainLineMode: 'forward' });
    const pairs = plugin.edgeDirections(edge({ fromEnd: 'none', toEnd: 'none' }));
    assert.deepEqual(pairs, [['A', 'B']]);
  });

  test('plainLineMode "both" links both notes to each other', () => {
    const plugin = createPlugin({ plainLineMode: 'both' });
    const pairs = plugin.edgeDirections(edge({ fromEnd: 'none', toEnd: 'none' }));
    assert.deepEqual(pairs, [
      ['A', 'B'],
      ['B', 'A'],
    ]);
  });

  test('plainLineMode "skip" produces no links', () => {
    const plugin = createPlugin({ plainLineMode: 'skip' });
    const pairs = plugin.edgeDirections(edge({ fromEnd: 'none', toEnd: 'none' }));
    assert.deepEqual(pairs, []);
  });

  test('an unrecognized plainLineMode falls back to forward-only', () => {
    const plugin = createPlugin({ plainLineMode: 'not-a-real-mode' });
    const pairs = plugin.edgeDirections(edge({ fromEnd: 'none', toEnd: 'none' }));
    assert.deepEqual(pairs, [['A', 'B']]);
  });
});
