'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { createPlugin } = require('./helpers/create-plugin');

describe('titleFromContent', () => {
  const plugin = createPlugin();

  test('plain text is used as-is', () => {
    assert.equal(plugin.titleFromContent('Main claim'), 'Main claim');
  });

  test('strips a heading marker', () => {
    assert.equal(plugin.titleFromContent('# ادعای اصلی'), 'ادعای اصلی');
  });

  test('strips an incomplete task checkbox', () => {
    assert.equal(plugin.titleFromContent('- [ ] کار ناتمام'), 'کار ناتمام');
  });

  test('strips a completed task checkbox', () => {
    assert.equal(plugin.titleFromContent('- [x] Done thing'), 'Done thing');
  });

  test('strips bold emphasis', () => {
    assert.equal(plugin.titleFromContent('**متن پررنگ**'), 'متن پررنگ');
  });

  test('strips a blockquote marker', () => {
    assert.equal(plugin.titleFromContent('> نقل قول'), 'نقل قول');
  });

  test('resolves a piped wikilink to its alias', () => {
    assert.equal(plugin.titleFromContent('[[note|نام نمایشی]]'), 'نام نمایشی');
  });

  test('resolves a bare wikilink to its target', () => {
    assert.equal(plugin.titleFromContent('[[Some note]]'), 'Some note');
  });

  test('resolves a markdown link to its display text', () => {
    assert.equal(plugin.titleFromContent('[Click here](https://example.com)'), 'Click here');
  });

  test('strips a numbered list marker', () => {
    assert.equal(plugin.titleFromContent('1. First item'), 'First item');
  });

  test('strips inline code backticks', () => {
    assert.equal(plugin.titleFromContent('`code span`'), 'code span');
  });

  test('strips combined emphasis and inline code', () => {
    assert.equal(plugin.titleFromContent('**bold** and `code` and _italic_'), 'bold and code and italic');
  });

  test('skips YAML frontmatter and uses the first real line', () => {
    const content = '---\nkey: value\ntags: [a, b]\n---\nFirst real line';
    assert.equal(plugin.titleFromContent(content), 'First real line');
  });

  test('skips blank lines after frontmatter', () => {
    const content = '---\nkey: value\n---\n\n\nFirst real line';
    assert.equal(plugin.titleFromContent(content), 'First real line');
  });

  test('skips blank lines before the first real line (no frontmatter)', () => {
    assert.equal(plugin.titleFromContent('\n\n  \nActual title'), 'Actual title');
  });

  test('an unterminated frontmatter block is not treated as frontmatter', () => {
    // No closing "---" is found, so the opening "---" itself must be considered as content;
    // it is a horizontal rule and contributes no title, so the next line is used instead.
    const content = '---\nNot frontmatter after all\nReal title';
    assert.equal(plugin.titleFromContent(content), 'Not frontmatter after all');
  });

  test('a lone horizontal rule line is skipped, not used as a title', () => {
    assert.equal(plugin.titleFromContent('***\nActual title'), 'Actual title');
  });

  test('empty content yields an empty title', () => {
    assert.equal(plugin.titleFromContent(''), '');
  });

  test('content with only blank lines yields an empty title', () => {
    assert.equal(plugin.titleFromContent('\n\n   \n'), '');
  });

  test('a title longer than 100 characters is truncated', () => {
    const long = 'a'.repeat(150);
    const result = plugin.titleFromContent(long);
    assert.equal(result.length, 100);
    assert.equal(result, 'a'.repeat(100));
  });
});

describe('stripMarkdown', () => {
  const plugin = createPlugin();

  test('removes leading list bullets', () => {
    assert.equal(plugin.stripMarkdown('- list item'), 'list item');
    assert.equal(plugin.stripMarkdown('* list item'), 'list item');
    assert.equal(plugin.stripMarkdown('+ list item'), 'list item');
  });

  test('removes strikethrough and highlight marks', () => {
    assert.equal(plugin.stripMarkdown('~~gone~~'), 'gone');
    assert.equal(plugin.stripMarkdown('==highlighted=='), 'highlighted');
  });

  test('treats a run of dashes as a horizontal rule with no title', () => {
    assert.equal(plugin.stripMarkdown('---'), '');
    assert.equal(plugin.stripMarkdown('- - -'), '');
  });

  test('trims surrounding whitespace', () => {
    assert.equal(plugin.stripMarkdown('   spaced out   '), 'spaced out');
  });

  test('empty and undefined input yields empty string', () => {
    assert.equal(plugin.stripMarkdown(''), '');
    assert.equal(plugin.stripMarkdown(undefined), '');
  });
});

describe('sanitizeFileName', () => {
  const plugin = createPlugin();

  test('strips characters illegal in file names', () => {
    assert.equal(plugin.sanitizeFileName('a/b\\c:d*e?f"g<h>i|j#k^l[m]n'), 'abcdefghijklmn');
  });

  test('collapses internal whitespace runs to a single space', () => {
    assert.equal(plugin.sanitizeFileName('too   many    spaces'), 'too many spaces');
  });

  test('strips leading dots', () => {
    assert.equal(plugin.sanitizeFileName('...hidden name'), 'hidden name');
  });

  test('empty input yields empty string', () => {
    assert.equal(plugin.sanitizeFileName(''), '');
  });
});
