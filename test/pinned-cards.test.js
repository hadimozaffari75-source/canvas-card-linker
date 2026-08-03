'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { createPlugin } = require('./helpers/create-plugin');

describe('isPinnedText', () => {
  const plugin = createPlugin();

  test('a first line starting with "." is pinned', () => {
    assert.equal(plugin.isPinnedText('. ایده جالب'), true);
  });

  test('a first line starting with "." and no following space is pinned', () => {
    assert.equal(plugin.isPinnedText('.ایده جالب'), true);
  });

  test('leading whitespace before the "." still counts as pinned', () => {
    assert.equal(plugin.isPinnedText('   . ایده جالب'), true);
  });

  test('a dot later in the line does not count', () => {
    assert.equal(plugin.isPinnedText('e.g. this is not pinned'), false);
  });

  test('an ordinary card is not pinned', () => {
    assert.equal(plugin.isPinnedText('Main claim'), false);
  });

  test('only the first line matters', () => {
    assert.equal(plugin.isPinnedText('Main claim\n. not the first line'), false);
  });

  test('non-string input is not pinned', () => {
    assert.equal(plugin.isPinnedText(undefined), false);
    assert.equal(plugin.isPinnedText(null), false);
  });
});

describe('stripPinMarker', () => {
  const plugin = createPlugin();

  test('removes the marker dot and one following space', () => {
    assert.equal(plugin.stripPinMarker('. ایده جالب'), 'ایده جالب');
  });

  test('removes the marker dot with no following space', () => {
    assert.equal(plugin.stripPinMarker('.ایده جالب'), 'ایده جالب');
  });

  test('only touches the first line, body text is untouched', () => {
    assert.equal(
      plugin.stripPinMarker('. ایده جالب\nتوضیح بیشتر. با نقطه.'),
      'ایده جالب\nتوضیح بیشتر. با نقطه.'
    );
  });
});

describe('snippetFromContent (used for the quoted preview of a pinned card)', () => {
  const plugin = createPlugin();

  test('produces a clean single-line snippet without filename sanitization', () => {
    assert.equal(plugin.snippetFromContent('# ایده: جالب'), 'ایده: جالب');
  });

  test('keeps characters that titleFromContent would strip for a file name', () => {
    // sanitizeFileName would remove ":" — the display snippet should not.
    assert.equal(plugin.snippetFromContent('نکته: توضیح'), 'نکته: توضیح');
  });

  test('skips frontmatter like titleFromContent does', () => {
    assert.equal(plugin.snippetFromContent('---\nkey: value\n---\nReal line'), 'Real line');
  });
});
