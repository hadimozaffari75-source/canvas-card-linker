'use strict';

/*
 * Canvas Card Linker
 * ------------------
 * 1) Text cards on a Canvas are converted into real notes, named after the card's first line.
 * 2) Labeled arrows between cards are mirrored inside the source note as wikilinks:
 *        Critique of this claim: [[Second note]]
 *
 * Rather than relying on Obsidian's undocumented Canvas view API, this plugin reads and writes
 * the .canvas file itself (plain JSON), which is more stable across Obsidian updates.
 */

const { Plugin, PluginSettingTab, Setting, TFile, normalizePath, Notice, Menu } = require('obsidian');

/* ------------------------------------------------------------------ *
 * Localization
 * ------------------------------------------------------------------ */

const LOCALES = {
  en: {
    commandName: 'Convert cards and connections in the current canvas',
    ribbonTooltip: 'Canvas Card Linker',
    menuProcessNow: 'Process current canvas now',
    menuSetHotkey: 'Set or change hotkey…',
    menuHotkeySet: '✓ Hotkey is set — automation follows the toggles below',
    menuHotkeyMissing: '⚠ No hotkey set — processing is temporarily automatic',
    menuAutoConvert: 'Auto-convert cards to notes',
    menuAutoLinks: 'Auto-insert arrow label links',
    menuOpenSettings: 'Open full plugin settings',
    menuOn: 'on',
    menuOff: 'off',
    noticeOpenCanvasFirst: 'Open a Canvas file first.',
    noticeProcessed: 'Canvas processed: cards and links updated.',
    noticeError: 'Canvas processing failed; see the console for details.',
    noticeHotkeyFallback: 'Go to Settings → Hotkeys and search for "Canvas Card Linker".',
    noticeSettingsFallback: 'Open Canvas Card Linker settings from Settings → Community plugins.',
    untitledCard: 'Untitled card',
    defaultLinksHeading: '## Connections',
    settingsIntro:
      'A ribbon icon is also available. Clicking it opens a menu with "Process now", "Set hotkey", and the toggles below. If no hotkey is assigned to the processing command, the plugin temporarily treats both options below as enabled so it keeps working.',
    setAutoConvertName: 'Auto-convert cards to notes',
    setAutoConvertDesc:
      'Off by default. When on, a new card becomes a note shortly after you stop typing in it. Leaving this off and using the hotkey instead means nothing ever changes while you work.',
    setAutoLinksName: 'Auto-insert arrow label links',
    setAutoLinksDesc:
      'Off by default. Typing an arrow label also modifies the canvas file, so enabling this forces the live view to reload and your typing jumps. Prefer the hotkey after you finish labeling.',
    setFolderName: 'Folder for new notes',
    setFolderDesc: 'Leave empty to create notes in the same folder as the canvas file.',
    setFolderPlaceholder: 'e.g. Notes/Canvas',
    setUnlabeledName: 'Include unlabeled connections',
    setUnlabeledDesc: 'Insert arrows without a label as a plain [[target note]] link.',
    setSyncTitleName: 'Keep note name in sync with first line',
    setSyncTitleDesc:
      "If you later change a note's first line, the file is renamed to match. Wikilinks across the vault are updated automatically.",
    setDebounceName: 'Automatic processing delay (ms)',
    setDebounceDesc:
      'How long to wait after the last canvas change before processing, when the toggles above are enabled.',
    setHeadingName: 'Connections section heading',
    setHeadingDesc: 'Heading placed above the generated link list inside notes. Leave empty for the default.',
    setPlainLineName: 'Lines without arrowheads',
    setPlainLineDesc: 'How to treat a connection drawn with no arrowhead on either end.',
    plainLineBoth: 'Link both notes to each other',
    plainLineForward: 'Link in drawing direction only',
    plainLineSkip: 'Ignore them',
    setDoubleArrowName: 'Double-headed arrows',
    setDoubleArrowDesc: 'An arrow with a head on both ends creates a link in each note.',
    setGroupTagName: 'Add canvas group as a tag',
    setGroupTagDesc:
      'When a card sits inside a named group on the canvas, add that group name as a tag in the generated section.',
    sectionBehavior: 'Behavior',
    sectionConnections: 'Connections',
    sectionOutput: 'Output',
  },
  fa: {
    commandName: 'تبدیل کارت‌ها و ارتباط‌های کانواس فعلی',
    ribbonTooltip: 'Canvas Card Linker',
    menuProcessNow: 'پردازش کانواس فعلی الان',
    menuSetHotkey: 'تعیین/تغییر شورتکات…',
    menuHotkeySet: '✓ شورتکات تنظیم است — حالت خودکار فقط طبق سوییچ‌های زیر است',
    menuHotkeyMissing: '⚠ شورتکاتی تنظیم نشده — پردازش موقتاً کاملاً خودکار است',
    menuAutoConvert: 'تبدیل خودکار کارت به نوت',
    menuAutoLinks: 'درج خودکار لینکِ برچسبِ پیکان',
    menuOpenSettings: 'باز کردنِ تنظیمات کامل پلاگین',
    menuOn: 'روشن',
    menuOff: 'خاموش',
    noticeOpenCanvasFirst: 'ابتدا یک فایل Canvas را باز کنید.',
    noticeProcessed: 'کانواس پردازش شد: کارت‌ها و لینک‌ها به‌روزرسانی شدند.',
    noticeError: 'پردازش کانواس با خطا مواجه شد؛ برای جزئیات کنسول را ببینید.',
    noticeHotkeyFallback: 'به Settings → Hotkeys بروید و «Canvas Card Linker» را جست‌وجو کنید.',
    noticeSettingsFallback: 'از Settings → Community plugins وارد تنظیمات Canvas Card Linker شوید.',
    untitledCard: 'کارت بدون عنوان',
    defaultLinksHeading: '## ارتباط‌ها',
    settingsIntro:
      'یک آیکون در نوار کناری هم اضافه شده که با کلیک روی آن، منویی شامل «پردازش الان»، «تعیین شورتکات» و همین سوییچ‌های زیر باز می‌شود. اگر برای دستور پردازش هیچ شورتکاتی تنظیم نشده باشد، پلاگین برای اینکه از کار نیفتد، به‌طور موقت هر دو گزینه‌ی زیر را روشن در نظر می‌گیرد.',
    setAutoConvertName: 'تبدیل خودکار کارت به نوت',
    setAutoConvertDesc:
      'پیش‌فرض خاموش. اگر روشن کنید، کمی بعد از تمام‌شدنِ تایپ در یک کارتِ جدید، خودکار به نوت تبدیل می‌شود. خاموش‌ماندن و استفاده از شورتکات یعنی هیچ‌وقت وسط کار چیزی خودش‌به‌خود تغییر نمی‌کند.',
    setAutoLinksName: 'درج خودکار لینکِ برچسبِ پیکان‌ها',
    setAutoLinksDesc:
      'پیش‌فرض خاموش. چون تایپ‌کردن برچسبِ پیکان هم فایل کانواس را تغییر می‌دهد، روشن‌کردن این گزینه باعث می‌شود ویوی زنده دوباره لود شود و نوشتن‌تان بپرد. بهتر است بعد از تمام‌شدن نوشتنِ برچسب، شورتکات را بزنید.',
    setFolderName: 'پوشه نوت‌های جدید',
    setFolderDesc: 'اگر خالی بگذارید، نوت جدید در همان پوشه‌ای ساخته می‌شود که فایل کانواس در آن قرار دارد.',
    setFolderPlaceholder: 'مثلاً: نوت‌ها/کانواس',
    setUnlabeledName: 'نمایش ارتباط‌های بدون برچسب',
    setUnlabeledDesc: 'پیکان‌های بدون متن هم به‌صورت لینک ساده‌ی [[نوت مقصد]] درج شوند.',
    setSyncTitleName: 'همگام‌سازی نام نوت با سطر اول',
    setSyncTitleDesc:
      'اگر بعداً سطر اول یک نوت را تغییر دهید، نام فایل هم به‌روزرسانی می‌شود. لینک‌های ویکی در کل گنجینه خودکار اصلاح می‌شوند.',
    setDebounceName: 'زمان تأخیر پردازش خودکار (میلی‌ثانیه)',
    setDebounceDesc:
      'وقتی سوییچ‌های بالا روشن باشند، پس از آخرین تغییر روی کانواس این‌قدر صبر می‌کند و سپس پردازش می‌کند.',
    setHeadingName: 'عنوان بخش ارتباط‌ها',
    setHeadingDesc: 'سرتیتری که بالای فهرست خودکار لینک‌ها در متن نوت درج می‌شود. برای حالت پیش‌فرض خالی بگذارید.',
    setPlainLineName: 'خطوط بدون سرپیکان',
    setPlainLineDesc: 'ارتباطی که هیچ سرپیکانی در دو طرفش ندارد چطور تفسیر شود.',
    plainLineBoth: 'لینک در هر دو نوت',
    plainLineForward: 'فقط در جهت رسم',
    plainLineSkip: 'نادیده گرفته شود',
    setDoubleArrowName: 'پیکان‌های دوسر',
    setDoubleArrowDesc: 'پیکانی که در هر دو طرفش سرپیکان دارد، در هر دو نوت لینک ایجاد می‌کند.',
    setGroupTagName: 'افزودن گروهِ کانواس به‌عنوان تگ',
    setGroupTagDesc:
      'اگر کارتی داخل یک گروهِ نام‌دار روی کانواس باشد، نام آن گروه به‌صورت تگ در بخش تولیدشده اضافه می‌شود.',
    sectionBehavior: 'رفتار',
    sectionConnections: 'ارتباط‌ها',
    sectionOutput: 'خروجی',
  },
};

function detectLocale() {
  try {
    const lang = window.localStorage.getItem('language');
    if (lang && LOCALES[lang]) return lang;
  } catch (e) {
    /* localStorage unavailable — fall through to English */
  }
  return 'en';
}

let activeLocale = 'en';
function t(key) {
  const table = LOCALES[activeLocale] || LOCALES.en;
  return table[key] !== undefined ? table[key] : LOCALES.en[key];
}

/* ------------------------------------------------------------------ *
 * Settings
 * ------------------------------------------------------------------ */

const DEFAULT_SETTINGS = {
  newNotesFolder: '',

  // Both automations are off by default: writing to the canvas file forces the live view to
  // reload, which resets the graph and interrupts typing. The hotkey runs everything on demand.
  autoConvertCards: false,
  autoProcessLinks: false,

  debounceMs: 2000,
  includeUnlabeledEdges: true,
  syncTitleWithFirstLine: true,

  // Empty means "use the localized default heading".
  linksHeading: '',

  // How to treat a connection with no arrowhead on either end: 'both' | 'forward' | 'skip'
  plainLineMode: 'forward',
  // An arrow with heads on both ends produces a link in each note.
  respectDoubleArrows: true,
  // Add the enclosing canvas group's name as a tag in the generated section.
  addGroupTag: false,

  // Persistent map: { [canvasPath]: { [nodeId]: notePath } }
  // Prevents duplicate notes when the live canvas view rewrites a converted card as text again.
  nodeFileMap: {},

  // Persistent map: { [canvasPath]: { [nodeId]: lastKnownTitle } }
  // The content-derived title we last synced a note's file name to. Lets us tell "the first
  // line changed" (resync the file name) apart from "the user renamed the file by hand"
  // (leave it alone) instead of blindly re-forcing the file name on every pass.
  titleSyncMap: {},
};

/* ------------------------------------------------------------------ *
 * Plugin
 * ------------------------------------------------------------------ */

module.exports = class CanvasCardLinkerPlugin extends Plugin {
  async onload() {
    activeLocale = detectLocale();

    await this.loadSettings();
    this.addSettingTab(new CanvasCardLinkerSettingTab(this.app, this));

    this.debounceTimers = new Map();
    this.lastWrittenCanvasContent = new Map();
    this.processingPaths = new Set();

    this.registerEvent(this.app.vault.on('modify', (file) => this.onCanvasFileEvent(file)));
    this.registerEvent(this.app.vault.on('create', (file) => this.onCanvasFileEvent(file)));
    this.registerEvent(this.app.vault.on('rename', (file, oldPath) => this.onFileRenamed(file, oldPath)));
    this.registerEvent(this.app.vault.on('delete', (file) => this.onFileDeleted(file)));

    this.addCommand({
      id: 'process-current-canvas',
      name: t('commandName'),
      hotkeys: [{ modifiers: ['Mod'], key: 'F12' }], // Ctrl+F12 on Windows/Linux, Cmd+F12 on macOS
      checkCallback: (checking) => {
        const activeFile = this.app.workspace.getActiveFile();
        if (activeFile && activeFile.extension === 'canvas') {
          if (!checking) this.scheduleProcess(activeFile, 0, true, {});
          return true;
        }
        return false;
      },
    });

    this.ribbonIconEl = this.addRibbonIcon('link', t('ribbonTooltip'), (evt) => this.showRibbonMenu(evt));

    // Prune map entries for canvases that no longer exist, once the vault is indexed.
    this.app.workspace.onLayoutReady(() => this.pruneNodeFileMap());
  }

  onunload() {
    for (const timer of this.debounceTimers.values()) clearTimeout(timer);
    this.debounceTimers.clear();
  }

  /* ---------------- map maintenance ---------------- */

  async pruneNodeFileMap() {
    let changed = false;
    for (const canvasPath of Object.keys(this.settings.nodeFileMap)) {
      if (!(this.app.vault.getAbstractFileByPath(canvasPath) instanceof TFile)) {
        delete this.settings.nodeFileMap[canvasPath];
        delete this.settings.titleSyncMap[canvasPath];
        changed = true;
        continue;
      }
      const nodeMap = this.settings.nodeFileMap[canvasPath];
      for (const nodeId of Object.keys(nodeMap)) {
        if (!(this.app.vault.getAbstractFileByPath(nodeMap[nodeId]) instanceof TFile)) {
          delete nodeMap[nodeId];
          changed = true;
        }
      }
    }
    for (const canvasPath of Object.keys(this.settings.titleSyncMap)) {
      if (!(this.app.vault.getAbstractFileByPath(canvasPath) instanceof TFile)) {
        delete this.settings.titleSyncMap[canvasPath];
        changed = true;
      }
    }
    if (changed) await this.saveSettings();
  }

  async onFileRenamed(file, oldPath) {
    let changed = false;
    const map = this.settings.nodeFileMap;

    // The canvas itself moved.
    if (map[oldPath]) {
      map[file.path] = map[oldPath];
      delete map[oldPath];
      changed = true;
    }

    // A note referenced by some canvas moved.
    for (const canvasPath of Object.keys(map)) {
      const nodeMap = map[canvasPath];
      for (const nodeId of Object.keys(nodeMap)) {
        if (nodeMap[nodeId] === oldPath) {
          nodeMap[nodeId] = file.path;
          changed = true;
        }
      }
    }

    if (changed) await this.saveSettings();
  }

  async onFileDeleted(file) {
    let changed = false;
    const map = this.settings.nodeFileMap;

    if (map[file.path]) {
      delete map[file.path];
      changed = true;
    }

    for (const canvasPath of Object.keys(map)) {
      const nodeMap = map[canvasPath];
      for (const nodeId of Object.keys(nodeMap)) {
        if (nodeMap[nodeId] === file.path) {
          delete nodeMap[nodeId];
          changed = true;
        }
      }
    }

    if (changed) await this.saveSettings();
  }

  /* ---------------- triggering ---------------- */

  onCanvasFileEvent(file) {
    if (!file || file.extension !== 'canvas') return;
    // Safety net: if the user removed the hotkey, fall back to full automation so the plugin
    // does not silently become useless.
    const noHotkey = !this.commandHasHotkey('process-current-canvas');
    const autoConvert = this.settings.autoConvertCards || noHotkey;
    const autoLinks = this.settings.autoProcessLinks || noHotkey;
    if (!autoConvert && !autoLinks) return;
    this.scheduleProcess(file, this.settings.debounceMs, false, {
      skipCardConvert: !autoConvert,
      skipEdgeLinks: !autoLinks,
    });
  }

  // Uses the undocumented hotkeyManager API. On any failure we assume a hotkey exists, so the
  // plugin stays in manual mode rather than surprising the user with automatic edits.
  commandHasHotkey(commandId) {
    try {
      const fullId = `${this.manifest.id}:${commandId}`;
      const hm = this.app.hotkeyManager;
      if (!hm) return true;
      if (typeof hm.getHotkeys === 'function') {
        const hotkeys = hm.getHotkeys(fullId);
        if (Array.isArray(hotkeys)) return hotkeys.length > 0;
      }
      const custom = hm.customKeys && hm.customKeys[fullId];
      if (Array.isArray(custom)) return custom.length > 0;
      const def = hm.defaultKeys && hm.defaultKeys[fullId];
      if (Array.isArray(def)) return def.length > 0;
      return true;
    } catch (e) {
      return true;
    }
  }

  scheduleProcess(file, delay, manual, opts = {}) {
    const path = file.path;
    if (this.debounceTimers.has(path)) clearTimeout(this.debounceTimers.get(path));
    const timer = setTimeout(() => {
      this.debounceTimers.delete(path);
      this.processCanvas(path, manual, opts);
    }, delay);
    this.debounceTimers.set(path, timer);
  }

  /* ---------------- ribbon menu ---------------- */

  showRibbonMenu(evt) {
    const menu = new Menu();
    const hasHotkey = this.commandHasHotkey('process-current-canvas');
    const state = (on) => (on ? t('menuOn') : t('menuOff'));

    menu.addItem((item) =>
      item
        .setTitle(t('menuProcessNow'))
        .setIcon('play')
        .onClick(() => {
          const activeFile = this.app.workspace.getActiveFile();
          if (activeFile && activeFile.extension === 'canvas') {
            this.scheduleProcess(activeFile, 0, true, {});
          } else {
            new Notice(t('noticeOpenCanvasFirst'));
          }
        })
    );

    menu.addSeparator();

    menu.addItem((item) =>
      item.setTitle(t('menuSetHotkey')).setIcon('keyboard').onClick(() => this.openHotkeySettings())
    );

    menu.addItem((item) =>
      item.setTitle(hasHotkey ? t('menuHotkeySet') : t('menuHotkeyMissing')).setDisabled(true)
    );

    menu.addSeparator();

    menu.addItem((item) =>
      item
        .setTitle(`${t('menuAutoConvert')}: ${state(this.settings.autoConvertCards)}`)
        .setIcon(this.settings.autoConvertCards ? 'check-square' : 'square')
        .onClick(async () => {
          this.settings.autoConvertCards = !this.settings.autoConvertCards;
          await this.saveSettings();
        })
    );

    menu.addItem((item) =>
      item
        .setTitle(`${t('menuAutoLinks')}: ${state(this.settings.autoProcessLinks)}`)
        .setIcon(this.settings.autoProcessLinks ? 'check-square' : 'square')
        .onClick(async () => {
          this.settings.autoProcessLinks = !this.settings.autoProcessLinks;
          await this.saveSettings();
        })
    );

    menu.addSeparator();

    menu.addItem((item) =>
      item.setTitle(t('menuOpenSettings')).setIcon('settings').onClick(() => this.openPluginSettings())
    );

    menu.showAtMouseEvent(evt);
  }

  openHotkeySettings() {
    try {
      this.app.setting.open();
      this.app.setting.openTabById('hotkeys');
      setTimeout(() => {
        const tab = this.app.setting.activeTab;
        if (tab && tab.searchInputEl) {
          tab.searchInputEl.value = 'Canvas Card Linker';
          tab.searchInputEl.dispatchEvent(new Event('input'));
          tab.searchInputEl.focus();
        }
      }, 50);
    } catch (e) {
      new Notice(t('noticeHotkeyFallback'));
    }
  }

  openPluginSettings() {
    try {
      this.app.setting.open();
      this.app.setting.openTabById(this.manifest.id);
    } catch (e) {
      new Notice(t('noticeSettingsFallback'));
    }
  }

  /* ---------------- processing ---------------- */

  async processCanvas(path, manual, opts = {}) {
    if (this.processingPaths.has(path)) {
      setTimeout(() => this.processCanvas(path, manual, opts), 300);
      return;
    }
    this.processingPaths.add(path);
    try {
      await this.processCanvasInner(path, opts);
      if (manual) new Notice(t('noticeProcessed'));
    } catch (e) {
      console.error('Canvas Card Linker: processing failed', e);
      if (manual) new Notice(t('noticeError'));
    } finally {
      this.processingPaths.delete(path);
    }
  }

  async processCanvasInner(path, opts = {}) {
    const file = this.app.vault.getAbstractFileByPath(path);
    if (!file || !(file instanceof TFile)) return;

    const raw = await this.app.vault.read(file);
    // Ignore the echo of our own write.
    if (this.lastWrittenCanvasContent.get(path) === raw) return;

    let data;
    try {
      data = JSON.parse(raw);
    } catch (e) {
      return; // partially written or invalid
    }
    if (!data || !Array.isArray(data.nodes)) return;

    let changed = false;
    const usedNames = new Set(this.app.vault.getMarkdownFiles().map((f) => f.path.toLowerCase()));
    const nodeMap = this.getNodeMapForCanvas(path);
    let nodeMapChanged = false;

    if (!opts.skipCardConvert) {
      const titleMap = this.settings.syncTitleWithFirstLine ? this.getNodeTitleMapForCanvas(path) : null;

      for (const node of data.nodes) {
        // A card whose first line starts with "." stays a card — it is never turned into a
        // note. See isPinnedText().
        if (node.type === 'text' && typeof node.text === 'string' && !this.isPinnedText(node.text)) {
          // A brand-new card with nothing typed into it yet: wait rather than converting it now
          // with a placeholder name. This matters most with automatic (debounced) processing,
          // which can otherwise catch a card before even its first character — e.g. a pinning
          // "." — has been typed, turning it into a real note before the pin marker ever had a
          // chance to apply. A card already tracked in nodeMap (previously converted) is left
          // alone here; that resync path is handled inside resolveTextNode.
          if (!nodeMap[node.id] && node.text.trim() === '') continue;

          const result = await this.resolveTextNode(node, file, nodeMap, usedNames, titleMap);
          if (result.changed) changed = true;
          if (result.mapChanged) nodeMapChanged = true;
        }
      }

      const currentNodeIds = new Set(data.nodes.map((n) => n.id));
      for (const id of Object.keys(nodeMap)) {
        if (!currentNodeIds.has(id)) {
          delete nodeMap[id];
          nodeMapChanged = true;
        }
      }

      if (titleMap) {
        for (const node of data.nodes) {
          if (node.type === 'file' && node.file) {
            const renamed = await this.maybeRenameToMatchFirstLine(node, usedNames, titleMap);
            if (renamed) {
              changed = true;
              if (nodeMap[node.id]) {
                nodeMap[node.id] = node.file;
                nodeMapChanged = true;
              }
            }
          }
        }
        for (const id of Object.keys(titleMap)) {
          if (!currentNodeIds.has(id)) {
            delete titleMap[id];
            nodeMapChanged = true;
          }
        }
      }

      if (nodeMapChanged) await this.saveSettings();
    }

    if (!opts.skipEdgeLinks) {
      const idToFile = new Map();
      const idToPinnedText = new Map();
      for (const node of data.nodes) {
        if (node.type === 'file' && node.file) {
          idToFile.set(node.id, node.file);
        } else if (node.type === 'text' && typeof node.text === 'string' && this.isPinnedText(node.text)) {
          idToPinnedText.set(node.id, node.text);
        }
      }

      const groupsByPath = this.settings.addGroupTag
        ? this.mapNodesToGroups(data.nodes, idToFile)
        : new Map();

      // Group connections by source note, honoring arrowhead direction. The source must
      // already be a real note; a pinned card as a target is recorded as quoted text instead
      // of a wikilink, since it has no note to link to.
      const bySource = new Map();
      for (const edge of data.edges || []) {
        const label = (edge.label || '').trim();
        if (!label && !this.settings.includeUnlabeledEdges) continue;

        for (const [fromId, toId] of this.edgeDirections(edge)) {
          const sourcePath = idToFile.get(fromId);
          if (!sourcePath) continue;

          if (idToFile.has(toId)) {
            if (!bySource.has(sourcePath)) bySource.set(sourcePath, []);
            bySource.get(sourcePath).push({ label, targetPath: idToFile.get(toId) });
            continue;
          }

          const pinnedText = idToPinnedText.get(toId);
          if (pinnedText !== undefined) {
            const snippet = this.snippetFromContent(this.stripPinMarker(pinnedText)) || t('untitledCard');
            if (!bySource.has(sourcePath)) bySource.set(sourcePath, []);
            bySource.get(sourcePath).push({ label, pinnedSnippet: snippet });
          }
        }
      }

      const allNotePaths = new Set(idToFile.values());
      for (const notePath of allNotePaths) {
        await this.updateNoteLinksBlock(
          notePath,
          bySource.get(notePath) || [],
          groupsByPath.get(notePath) || []
        );
      }
    }

    if (changed) {
      const newRaw = JSON.stringify(data, null, 2);
      this.lastWrittenCanvasContent.set(path, newRaw);
      await this.app.vault.modify(file, newRaw);
    }
  }

  /*
   * Canvas edges carry `fromEnd` and `toEnd`, each either "none" or "arrow".
   * Obsidian's defaults are fromEnd = "none" and toEnd = "arrow", so an ordinary arrow points
   * from the source card to the target card. Returns the [from, to] pairs a given edge implies.
   */
  edgeDirections(edge) {
    const toArrow = edge.toEnd === undefined ? true : edge.toEnd === 'arrow';
    const fromArrow = edge.fromEnd === undefined ? false : edge.fromEnd === 'arrow';

    if (toArrow && fromArrow) {
      const pairs = [[edge.fromNode, edge.toNode]];
      if (this.settings.respectDoubleArrows) pairs.push([edge.toNode, edge.fromNode]);
      return pairs;
    }
    if (toArrow) return [[edge.fromNode, edge.toNode]];
    if (fromArrow) return [[edge.toNode, edge.fromNode]];

    // No arrowheads at all — a plain line.
    switch (this.settings.plainLineMode) {
      case 'both':
        return [
          [edge.fromNode, edge.toNode],
          [edge.toNode, edge.fromNode],
        ];
      case 'skip':
        return [];
      default:
        return [[edge.fromNode, edge.toNode]];
    }
  }

  /*
   * Canvas group membership is geometric: a card belongs to a group when it sits fully inside
   * the group's rectangle. Nested groups mean a card can belong to several.
   */
  mapNodesToGroups(nodes, idToFile) {
    const groups = nodes.filter(
      (n) => n.type === 'group' && typeof n.label === 'string' && n.label.trim()
    );
    const result = new Map();
    if (!groups.length) return result;

    for (const node of nodes) {
      const notePath = idToFile.get(node.id);
      if (!notePath) continue;
      const labels = [];
      for (const group of groups) {
        if (group.id === node.id) continue;
        if (this.isInside(node, group)) labels.push(group.label.trim());
      }
      if (labels.length) result.set(notePath, labels);
    }
    return result;
  }

  isInside(node, group) {
    const nx = Number(node.x);
    const ny = Number(node.y);
    const nw = Number(node.width) || 0;
    const nh = Number(node.height) || 0;
    const gx = Number(group.x);
    const gy = Number(group.y);
    const gw = Number(group.width) || 0;
    const gh = Number(group.height) || 0;
    if ([nx, ny, gx, gy].some((v) => Number.isNaN(v))) return false;
    return nx >= gx && ny >= gy && nx + nw <= gx + gw && ny + nh <= gy + gh;
  }

  getNodeMapForCanvas(canvasPath) {
    if (!this.settings.nodeFileMap[canvasPath]) this.settings.nodeFileMap[canvasPath] = {};
    return this.settings.nodeFileMap[canvasPath];
  }

  getNodeTitleMapForCanvas(canvasPath) {
    if (!this.settings.titleSyncMap[canvasPath]) this.settings.titleSyncMap[canvasPath] = {};
    return this.settings.titleSyncMap[canvasPath];
  }

  /*
   * A card whose first line starts with "." is a "pinned" card: it is left as a card on the
   * canvas instead of being converted into a note. An arrow pointing at it from a note still
   * records the connection, but as quoted text (there is no note to link to) rather than a
   * wikilink. As soon as the leading "." is removed, the card converts to a note normally on
   * the next pass, and any connections pointing at it switch back to real wikilinks.
   */
  isPinnedText(text) {
    if (typeof text !== 'string') return false;
    const firstLine = text.split('\n', 1)[0] || '';
    return firstLine.trim().startsWith('.');
  }

  // Removes the leading "." marker (and one following space, if present) from a pinned card's
  // first line, so it doesn't show up in the quoted snippet recorded on the source note.
  stripPinMarker(text) {
    const lines = (text || '').split('\n');
    lines[0] = (lines[0] || '').replace(/^\s*\.\s?/, '');
    return lines.join('\n');
  }

  // The name given to a card that has no usable text yet (e.g. it was processed the instant it
  // was created, before anything was typed into it).
  fallbackCardTitle(nodeId) {
    return `${t('untitledCard')} ${String(nodeId).slice(0, 6)}`;
  }

  // True if `basename` looks like one of our own fallbackCardTitle() names. No real user would
  // deliberately choose this exact pattern, so seeing it lets maybeRenameToMatchFirstLine tell
  // "this was never a deliberate rename" apart from "the user renamed this file on purpose".
  isFallbackTitle(basename) {
    return typeof basename === 'string' && basename.startsWith(`${t('untitledCard')} `);
  }

  // Creates a note for a card, or — if this card was converted before — syncs the existing note
  // instead. This is what prevents duplicate notes when the live canvas view rewrites the card.
  //
  // `titleMap` (nullable) records, for a freshly created note, the content-derived title used
  // at creation time — including a fallback name if the card had no usable text yet. Without
  // this, maybeRenameToMatchFirstLine's "don't fight a manual rename" safeguard would treat
  // that fallback name as a deliberate user choice and never correct it once real text arrives.
  async resolveTextNode(node, canvasFile, nodeMap, usedNames, titleMap) {
    const text = node.text;
    const existingPath = nodeMap[node.id];

    if (existingPath) {
      const existingFile = this.app.vault.getAbstractFileByPath(existingPath);
      if (existingFile instanceof TFile) {
        let currentContent = null;
        try {
          currentContent = await this.app.vault.read(existingFile);
        } catch (e) {
          /* fall through and rewrite */
        }
        if (currentContent !== text) {
          try {
            await this.app.vault.modify(existingFile, text);
          } catch (e) {
            console.error('Canvas Card Linker: could not update note', e);
          }
        }
        node.type = 'file';
        node.file = existingPath;
        delete node.text;
        return { changed: true, mapChanged: false };
      }
      // The note was deleted outside the plugin; create a fresh one below.
    }

    const title = this.titleFromContent(text) || this.fallbackCardTitle(node.id);
    const folder = this.getTargetFolder(canvasFile);
    const filePath = this.buildUniquePath(folder, title, usedNames);

    try {
      const createdFile = await this.app.vault.create(filePath, text);
      usedNames.add(createdFile.path.toLowerCase());
    } catch (e) {
      console.error('Canvas Card Linker: could not create note', e);
      return { changed: false, mapChanged: false };
    }

    nodeMap[node.id] = filePath;
    if (titleMap) titleMap[node.id] = title;
    delete node.text;
    node.type = 'file';
    node.file = filePath;
    return { changed: true, mapChanged: true };
  }

  /*
   * Renames the note to match its first line, but only when the first line actually changed
   * since the last time we looked (tracked in titleMap, keyed by the stable canvas node id).
   * Without that check, re-processing the canvas on every hotkey press would force the file
   * name back to match the content on every pass — silently undoing a manual rename the user
   * did in Obsidian's file explorer, since the content's first line never changed.
   */
  async maybeRenameToMatchFirstLine(node, usedNames, titleMap) {
    const tfile = this.app.vault.getAbstractFileByPath(node.file);
    if (!tfile || !(tfile instanceof TFile) || tfile.extension !== 'md') return false;

    let content;
    try {
      content = await this.app.vault.read(tfile);
    } catch (e) {
      return false;
    }

    const desiredTitle = this.titleFromContent(content);
    if (!desiredTitle) return false;

    const lastKnownTitle = titleMap[node.id];

    if (lastKnownTitle === undefined) {
      // First time we see this node (e.g. it was converted under an older plugin version,
      // before title tracking existed). A name that still looks like our own "no text yet"
      // placeholder was never a deliberate choice, so it's safe to replace now that real
      // content exists — this is what lets a note stuck as "Untitled card …" heal itself.
      // Anything else might be a genuine manual rename, so just record the baseline and leave
      // the file alone this first time.
      if (!this.isFallbackTitle(tfile.basename)) {
        titleMap[node.id] = desiredTitle;
        return false;
      }
    } else if (lastKnownTitle === desiredTitle) {
      // The first line hasn't changed since last time — leave the file name as it is, even if
      // it no longer matches. A mismatch here means the user renamed the file on purpose.
      return false;
    }

    const folder = tfile.parent ? tfile.parent.path : '';
    const tempUsed = new Set(usedNames);
    tempUsed.delete(tfile.path.toLowerCase());
    const newPath = this.buildUniquePath(folder, desiredTitle, tempUsed);

    if (newPath === tfile.path) {
      titleMap[node.id] = desiredTitle;
      return false;
    }

    try {
      // renameFile also rewrites every wikilink pointing at this note across the vault.
      await this.app.fileManager.renameFile(tfile, newPath);
    } catch (e) {
      console.error('Canvas Card Linker: rename failed', e);
      return false;
    }

    titleMap[node.id] = desiredTitle;
    usedNames.delete(tfile.path.toLowerCase());
    usedNames.add(newPath.toLowerCase());
    node.file = newPath;
    return true;
  }

  getTargetFolder(canvasFile) {
    if (this.settings.newNotesFolder && this.settings.newNotesFolder.trim() !== '') {
      return normalizePath(this.settings.newNotesFolder.trim());
    }
    return canvasFile.parent ? canvasFile.parent.path : '';
  }

  buildUniquePath(folder, title, usedNames) {
    let counter = 1;
    let candidate = normalizePath(folder ? `${folder}/${title}.md` : `${title}.md`);
    while (usedNames.has(candidate.toLowerCase())) {
      counter += 1;
      candidate = normalizePath(folder ? `${folder}/${title} ${counter}.md` : `${title} ${counter}.md`);
    }
    return candidate;
  }

  /*
   * Finds the first real line of card/note content: skips a YAML frontmatter block and blank
   * lines, strips Markdown syntax from each candidate line, and returns the first one that
   * survives running through `clean` (e.g. "# My claim" becomes "My claim" before `clean` sees
   * it, rather than a file literally named "# My claim").
   */
  firstContentLine(content, clean) {
    if (!content) return '';
    const lines = content.split('\n');
    let i = 0;

    // Skip a YAML frontmatter block.
    if (lines[0] !== undefined && lines[0].trim() === '---') {
      let closing = -1;
      for (let j = 1; j < lines.length; j++) {
        if (lines[j].trim() === '---') {
          closing = j;
          break;
        }
      }
      if (closing !== -1) i = closing + 1;
    }

    for (; i < lines.length; i++) {
      const stripped = this.stripMarkdown(lines[i]);
      const result = clean(stripped);
      if (result) return result;
    }
    return '';
  }

  // Derives a note title: file-system-safe (used for the actual .md file name).
  titleFromContent(content) {
    return this.firstContentLine(content, (line) => this.sanitizeFileName(line));
  }

  // Derives a short display snippet: Markdown-stripped but not filename-sanitized, for showing
  // a pinned card's text inline in another note (e.g. inside «guillemets»).
  snippetFromContent(content) {
    return this.firstContentLine(content, (line) => line);
  }

  stripMarkdown(line) {
    let s = (line || '').trim();
    if (!s) return '';

    // A line that is only a horizontal rule carries no title.
    if (/^([-*_]\s*){3,}$/.test(s)) return '';

    // Leading block syntax: blockquotes, headings, list bullets, numbered lists, task checkboxes.
    s = s.replace(/^>+\s*/, '');
    s = s.replace(/^#{1,6}\s+/, '');
    s = s.replace(/^[-*+]\s+/, '');
    s = s.replace(/^\d+[.)]\s+/, '');
    s = s.replace(/^\[[ xX-]\]\s*/, '');

    // Inline links: [[note|alias]] -> alias, [[note]] -> note, [text](url) -> text.
    s = s.replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2');
    s = s.replace(/\[\[([^\]]+)\]\]/g, '$1');
    s = s.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1');

    // Inline emphasis and marks.
    s = s.replace(/`{1,3}([^`]*)`{1,3}/g, '$1');
    s = s.replace(/(\*\*\*|___)(.+?)\1/g, '$2');
    s = s.replace(/(\*\*|__)(.+?)\1/g, '$2');
    s = s.replace(/(\*|_)(.+?)\1/g, '$2');
    s = s.replace(/~~(.+?)~~/g, '$1');
    s = s.replace(/==(.+?)==/g, '$1');

    return s.trim();
  }

  sanitizeFileName(name) {
    if (!name) return '';
    let clean = name
      .replace(/[\\/:*?"<>|#^[\]]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/^\.+/, '')
      .trim();
    if (clean.length > 100) clean = clean.slice(0, 100).trim();
    return clean;
  }

  linksHeadingText() {
    const custom = (this.settings.linksHeading || '').trim();
    return custom || t('defaultLinksHeading');
  }

  tagFromGroupName(label) {
    const clean = String(label)
      .trim()
      .replace(/^#+/, '')
      .replace(/[\s\\/:*?"<>|[\]]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '');
    return clean ? `#${clean}` : '';
  }

  async updateNoteLinksBlock(notePath, edgesForNote, groupLabels) {
    const tfile = this.app.vault.getAbstractFileByPath(notePath);
    if (!tfile || !(tfile instanceof TFile) || tfile.extension !== 'md') return;

    let content;
    try {
      content = await this.app.vault.read(tfile);
    } catch (e) {
      return;
    }

    const startMarker = '<!-- canvas-card-linker:start -->';
    const endMarker = '<!-- canvas-card-linker:end -->';
    const blockRegex = new RegExp(
      `\\n?${this.escapeRegex(startMarker)}[\\s\\S]*?${this.escapeRegex(endMarker)}\\n?`
    );

    const seen = new Set();
    const lines = [];

    for (const { label, targetPath, pinnedSnippet } of edgesForNote) {
      let line;
      if (targetPath) {
        const targetFile = this.app.vault.getAbstractFileByPath(targetPath);
        if (!targetFile) continue;
        // fileToLinktext returns the shortest correct form for the user's link settings.
        const linktext = this.app.metadataCache.fileToLinktext(targetFile, tfile.path, false);
        line = label ? `${label}: [[${linktext}]]` : `[[${linktext}]]`;
      } else if (pinnedSnippet) {
        // The target is a pinned card (still on the canvas, not a note), so it is quoted
        // instead of linked.
        line = label ? `${label}: «${pinnedSnippet}»` : `«${pinnedSnippet}»`;
      } else {
        continue;
      }
      if (seen.has(line)) continue;
      seen.add(line);
      lines.push(line);
    }

    const uniqueTags = [
      ...new Set((groupLabels || []).map((g) => this.tagFromGroupName(g)).filter(Boolean)),
    ];

    let newContent;
    if (!lines.length && !uniqueTags.length) {
      if (!blockRegex.test(content)) return;
      newContent = content.replace(blockRegex, '\n');
    } else {
      const body = [];
      if (uniqueTags.length) body.push(uniqueTags.join(' '));
      if (lines.length) body.push(...lines);
      const block = `${startMarker}\n${this.linksHeadingText()}\n${body.join('\n')}\n${endMarker}`;
      newContent = blockRegex.test(content)
        ? content.replace(blockRegex, `\n${block}\n`)
        : `${content}${content.endsWith('\n') ? '' : '\n'}\n${block}\n`;
    }

    newContent = newContent.replace(/\n{3,}/g, '\n\n').replace(/[ \t]+$/gm, '').trimEnd() + '\n';
    if (newContent === content) return;

    await this.app.vault.modify(tfile, newContent);
  }

  escapeRegex(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  async loadSettings() {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
  }

  async saveSettings() {
    await this.saveData(this.settings);
  }
};

/* ------------------------------------------------------------------ *
 * Settings tab
 * ------------------------------------------------------------------ */

class CanvasCardLinkerSettingTab extends PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display() {
    const { containerEl } = this;
    containerEl.empty();

    containerEl.createEl('p', { text: t('settingsIntro'), cls: 'setting-item-description' });

    new Setting(containerEl).setName(t('sectionBehavior')).setHeading();

    new Setting(containerEl)
      .setName(t('setAutoConvertName'))
      .setDesc(t('setAutoConvertDesc'))
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.autoConvertCards).onChange(async (value) => {
          this.plugin.settings.autoConvertCards = value;
          await this.plugin.saveSettings();
        })
      );

    new Setting(containerEl)
      .setName(t('setAutoLinksName'))
      .setDesc(t('setAutoLinksDesc'))
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.autoProcessLinks).onChange(async (value) => {
          this.plugin.settings.autoProcessLinks = value;
          await this.plugin.saveSettings();
        })
      );

    new Setting(containerEl)
      .setName(t('setDebounceName'))
      .setDesc(t('setDebounceDesc'))
      .addText((text) =>
        text.setValue(String(this.plugin.settings.debounceMs)).onChange(async (value) => {
          const num = parseInt(value, 10);
          if (!isNaN(num) && num >= 200) {
            this.plugin.settings.debounceMs = num;
            await this.plugin.saveSettings();
          }
        })
      );

    new Setting(containerEl).setName(t('sectionConnections')).setHeading();

    new Setting(containerEl)
      .setName(t('setUnlabeledName'))
      .setDesc(t('setUnlabeledDesc'))
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.includeUnlabeledEdges).onChange(async (value) => {
          this.plugin.settings.includeUnlabeledEdges = value;
          await this.plugin.saveSettings();
        })
      );

    new Setting(containerEl)
      .setName(t('setPlainLineName'))
      .setDesc(t('setPlainLineDesc'))
      .addDropdown((drop) =>
        drop
          .addOption('forward', t('plainLineForward'))
          .addOption('both', t('plainLineBoth'))
          .addOption('skip', t('plainLineSkip'))
          .setValue(this.plugin.settings.plainLineMode)
          .onChange(async (value) => {
            this.plugin.settings.plainLineMode = value;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName(t('setDoubleArrowName'))
      .setDesc(t('setDoubleArrowDesc'))
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.respectDoubleArrows).onChange(async (value) => {
          this.plugin.settings.respectDoubleArrows = value;
          await this.plugin.saveSettings();
        })
      );

    new Setting(containerEl)
      .setName(t('setGroupTagName'))
      .setDesc(t('setGroupTagDesc'))
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.addGroupTag).onChange(async (value) => {
          this.plugin.settings.addGroupTag = value;
          await this.plugin.saveSettings();
        })
      );

    new Setting(containerEl).setName(t('sectionOutput')).setHeading();

    new Setting(containerEl)
      .setName(t('setFolderName'))
      .setDesc(t('setFolderDesc'))
      .addText((text) =>
        text
          .setPlaceholder(t('setFolderPlaceholder'))
          .setValue(this.plugin.settings.newNotesFolder)
          .onChange(async (value) => {
            this.plugin.settings.newNotesFolder = value;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName(t('setSyncTitleName'))
      .setDesc(t('setSyncTitleDesc'))
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.syncTitleWithFirstLine).onChange(async (value) => {
          this.plugin.settings.syncTitleWithFirstLine = value;
          await this.plugin.saveSettings();
        })
      );

    new Setting(containerEl)
      .setName(t('setHeadingName'))
      .setDesc(t('setHeadingDesc'))
      .addText((text) =>
        text
          .setPlaceholder(t('defaultLinksHeading'))
          .setValue(this.plugin.settings.linksHeading)
          .onChange(async (value) => {
            this.plugin.settings.linksHeading = value;
            await this.plugin.saveSettings();
          })
      );
  }
}
