'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { createPlugin } = require('./helpers/create-plugin');
const { createFakeApp } = require('./helpers/fake-vault');

describe('updateNoteLinksBlock', () => {
  test('writes a wikilink for a real note target', async () => {
    const { app } = createFakeApp({
      'Source.md': 'Source note',
      'Target.md': 'Target note',
    });
    const plugin = createPlugin({}, app);

    await plugin.updateNoteLinksBlock('Source.md', [{ label: 'Critique', targetPath: 'Target.md' }], []);

    const content = await app.vault.read(app.vault.getAbstractFileByPath('Source.md'));
    assert.match(content, /Critique: \[\[Target\]\]/);
  });

  test('writes a quoted snippet for a pinned-card target instead of a link', async () => {
    const { app } = createFakeApp({ 'Source.md': 'Source note' });
    const plugin = createPlugin({}, app);

    await plugin.updateNoteLinksBlock('Source.md', [{ label: 'ایده‌ها', pinnedSnippet: 'ایده جالب' }], []);

    const content = await app.vault.read(app.vault.getAbstractFileByPath('Source.md'));
    assert.match(content, /ایده‌ها: «ایده جالب»/);
  });

  test('mixes wikilinks and quoted snippets for the same note, deduplicated', async () => {
    const { app } = createFakeApp({
      'Source.md': 'Source note',
      'Target.md': 'Target note',
    });
    const plugin = createPlugin({}, app);

    await plugin.updateNoteLinksBlock(
      'Source.md',
      [
        { label: 'Critique', targetPath: 'Target.md' },
        { label: 'Critique', targetPath: 'Target.md' }, // duplicate, must be collapsed
        { label: 'ایده‌ها', pinnedSnippet: 'ایده جالب' },
      ],
      []
    );

    const content = await app.vault.read(app.vault.getAbstractFileByPath('Source.md'));
    const critiqueCount = (content.match(/Critique: \[\[Target\]\]/g) || []).length;
    assert.equal(critiqueCount, 1);
    assert.match(content, /ایده‌ها: «ایده جالب»/);
  });

  test('a pinned card that later converts to a note switches from quoted text to a wikilink', async () => {
    const { app } = createFakeApp({
      'Source.md': 'Source note',
      'Target.md': 'Target note',
    });
    const plugin = createPlugin({}, app);

    await plugin.updateNoteLinksBlock('Source.md', [{ label: 'ایده‌ها', pinnedSnippet: 'ایده جالب' }], []);
    let content = await app.vault.read(app.vault.getAbstractFileByPath('Source.md'));
    assert.match(content, /ایده‌ها: «ایده جالب»/);

    // Simulate the next processing pass, after the card converted to a real note.
    await plugin.updateNoteLinksBlock('Source.md', [{ label: 'ایده‌ها', targetPath: 'Target.md' }], []);
    content = await app.vault.read(app.vault.getAbstractFileByPath('Source.md'));
    assert.doesNotMatch(content, /«ایده جالب»/);
    assert.match(content, /ایده‌ها: \[\[Target\]\]/);
  });
});
