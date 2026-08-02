'use strict';

/*
 * Canvas Card Linker
 * -------------------
 * ۱) هر کارت متنی (text node) که روی کانواس اضافه می‌شود، خودکار به یک نوت (فایل .md)
 *    تبدیل می‌شود. نام فایل = سطر اول متن کارت.
 * ۲) روی هر پیکان (edge) بین دو کارت، برچسبی که می‌نویسید (مثلاً «نقد این ادعا») در نوت
 *    مبدأ به این صورت درج می‌شود:
 *        نقد این ادعا: [[نوت دوم]]
 *
 * پیاده‌سازی به‌جای استفاده از API داخلی و مستندنشده‌ی Canvas، فایل .canvas را که یک JSON
 * استاندارد است می‌خواند/می‌نویسد، بنابراین در برابر آپدیت‌های ابسیدین پایدارتر است.
 */

const { Plugin, PluginSettingTab, Setting, TFile, normalizePath, Notice, Menu } = require('obsidian');

const DEFAULT_SETTINGS = {
  newNotesFolder: '', // خالی = همان پوشه‌ی فایل کانواس

  // تبدیل خودکار کارتِ متنی به نوت: پیش‌فرض خاموش. همه‌چیز (هم تبدیل کارت‌ها، هم لینکِ برچسبِ
  // پیکان‌ها) فقط با شورتکات Ctrl+F12 / دستور دستی انجام می‌شود تا هیچ‌وقت وسط کار خودش‌به‌خود
  // چیزی روی کانواس تغییر نکند.
  autoConvertCards: false,

  // درج خودکار لینکِ برچسبِ پیکان‌ها داخل نوت: پیش‌فرض خاموش، چون همین‌طور که تایپ می‌کنید هم
  // فایل کانواس تغییر می‌کند و اگر این روشن باشد، ویوی زنده مجبور می‌شود دوباره لود شود و
  // نوشتنِ برچسب می‌پرد. توصیه می‌شود به‌جایش از شورتکات Ctrl+F12 استفاده کنید.
  autoProcessLinks: false,

  debounceMs: 2000,
  includeUnlabeledEdges: true,
  syncTitleWithFirstLine: true,
  linksHeading: '## ارتباط‌ها',
  // نگاشت ماندگار: { [مسیر کانواس]: { [شناسه کارت]: مسیر نوتِ ساخته‌شده } }
  // این نگاشت جلوی ساخت نوتِ تکراری را می‌گیرد وقتی ویوی زنده‌ی کانواس کارتِ تبدیل‌شده را
  // دوباره به‌صورت متنی بازمی‌نویسد (رفتار طبیعی ابسیدین که خودِ ویو حافظه‌ی جدا دارد).
  nodeFileMap: {},
};

module.exports = class CanvasCardLinkerPlugin extends Plugin {
  async onload() {
    await this.loadSettings();
    this.addSettingTab(new CanvasCardLinkerSettingTab(this.app, this));

    this.debounceTimers = new Map(); // path -> timeoutId
    this.lastWrittenCanvasContent = new Map(); // path -> آخرین محتوایی که خودمان نوشتیم (برای جلوگیری از حلقه)
    this.processingPaths = new Set(); // قفل برای جلوگیری از پردازش هم‌زمان یک فایل

    this.registerEvent(this.app.vault.on('modify', (file) => this.onCanvasFileEvent(file)));
    this.registerEvent(this.app.vault.on('create', (file) => this.onCanvasFileEvent(file)));

    this.addCommand({
      id: 'process-current-canvas',
      name: 'تبدیل کارت‌ها و ارتباط‌های کانواس فعلی',
      hotkeys: [{ modifiers: ['Mod'], key: 'F12' }], // ویندوز/لینوکس: Ctrl+F12 — مک: Cmd+F12
      checkCallback: (checking) => {
        const activeFile = this.app.workspace.getActiveFile();
        if (activeFile && activeFile.extension === 'canvas') {
          if (!checking) this.scheduleProcess(activeFile, 0, true);
          return true;
        }
        return false;
      },
    });

    this.ribbonIconEl = this.addRibbonIcon('link', 'Canvas Card Linker', (evt) => {
      this.showRibbonMenu(evt);
    });
  }

  onunload() {
    for (const timer of this.debounceTimers.values()) clearTimeout(timer);
    this.debounceTimers.clear();
  }

  onCanvasFileEvent(file) {
    if (!file || file.extension !== 'canvas') return;
    // اگر هیچ شورتکاتی برای دستورِ پردازش تنظیم نشده باشد (کاربر آن را حذف کرده)، به‌عنوان
    // شبکه‌ی ایمنی هر دو کار را خودکار انجام می‌دهیم تا کارکرد پلاگین از دست نرود.
    const noHotkey = !this.commandHasHotkey('process-current-canvas');
    const autoConvert = this.settings.autoConvertCards || noHotkey;
    const autoLinks = this.settings.autoProcessLinks || noHotkey;
    if (!autoConvert && !autoLinks) return;
    this.scheduleProcess(file, this.settings.debounceMs, false, {
      skipCardConvert: !autoConvert,
      skipEdgeLinks: !autoLinks,
    });
  }

  // بررسی می‌کند آیا دستورِ پردازش، شورتکاتی (پیش‌فرض یا سفارشی) دارد یا نه. از API داخلی و
  // مستندنشده‌ی hotkeyManager استفاده می‌کند؛ در صورت هر خطا یا نبودِ این API، برای ایمنی فرض
  // می‌کنیم شورتکات وجود دارد (یعنی خودکار روشن نمی‌شود، رفتار قبلی حفظ می‌شود).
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

  showRibbonMenu(evt) {
    const menu = new Menu();
    const hasHotkey = this.commandHasHotkey('process-current-canvas');

    menu.addItem((item) =>
      item
        .setTitle('پردازش کانواس فعلی الان')
        .setIcon('play')
        .onClick(() => {
          const activeFile = this.app.workspace.getActiveFile();
          if (activeFile && activeFile.extension === 'canvas') {
            this.scheduleProcess(activeFile, 0, true, {});
          } else {
            new Notice('ابتدا یک فایل Canvas را باز کنید.');
          }
        })
    );

    menu.addSeparator();

    menu.addItem((item) =>
      item
        .setTitle('تعیین/تغییر شورتکات...')
        .setIcon('keyboard')
        .onClick(() => this.openHotkeySettings())
    );

    menu.addItem((item) =>
      item
        .setTitle(
          hasHotkey
            ? '✓ شورتکات تنظیم است — حالت خودکار فقط طبق سوییچ‌های زیر است'
            : '⚠ شورتکاتی تنظیم نشده — پردازش موقتاً کاملاً خودکار است'
        )
        .setDisabled(true)
    );

    menu.addSeparator();

    menu.addItem((item) =>
      item
        .setTitle(`تبدیل خودکار کارت به نوت: ${this.settings.autoConvertCards ? 'روشن' : 'خاموش'}`)
        .setIcon(this.settings.autoConvertCards ? 'check-square' : 'square')
        .onClick(async () => {
          this.settings.autoConvertCards = !this.settings.autoConvertCards;
          await this.saveSettings();
        })
    );

    menu.addItem((item) =>
      item
        .setTitle(`درج خودکار لینکِ برچسبِ پیکان: ${this.settings.autoProcessLinks ? 'روشن' : 'خاموش'}`)
        .setIcon(this.settings.autoProcessLinks ? 'check-square' : 'square')
        .onClick(async () => {
          this.settings.autoProcessLinks = !this.settings.autoProcessLinks;
          await this.saveSettings();
        })
    );

    menu.addSeparator();

    menu.addItem((item) =>
      item
        .setTitle('باز کردنِ تنظیمات کامل پلاگین')
        .setIcon('settings')
        .onClick(() => this.openPluginSettings())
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
      new Notice('به Settings → Hotkeys بروید و «Canvas Card Linker» را جست‌وجو کنید.');
    }
  }

  openPluginSettings() {
    try {
      this.app.setting.open();
      this.app.setting.openTabById(this.manifest.id);
    } catch (e) {
      new Notice('از Settings → Community plugins وارد تنظیمات Canvas Card Linker شوید.');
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

  async processCanvas(path, manual, opts = {}) {
    if (this.processingPaths.has(path)) {
      // پردازش قبلی هنوز تمام نشده؛ کمی بعد دوباره تلاش می‌کنیم
      setTimeout(() => this.processCanvas(path, manual, opts), 300);
      return;
    }
    this.processingPaths.add(path);
    try {
      await this.processCanvasInner(path, opts);
      if (manual) new Notice('کانواس پردازش شد: کارت‌ها و لینک‌ها به‌روزرسانی شدند.');
    } catch (e) {
      console.error('Canvas Card Linker: خطا در پردازش کانواس', e);
      if (manual) new Notice('پردازش کانواس با خطا مواجه شد؛ برای جزئیات کنسول را ببینید.');
    } finally {
      this.processingPaths.delete(path);
    }
  }

  async processCanvasInner(path, opts = {}) {
    const file = this.app.vault.getAbstractFileByPath(path);
    if (!file || !(file instanceof TFile)) return;

    const raw = await this.app.vault.read(file);
    // اگر این همان چیزی است که خودمان لحظه‌ای پیش نوشتیم، یعنی این رویداد پژواک نوشتن خودمان است
    if (this.lastWrittenCanvasContent.get(path) === raw) return;

    let data;
    try {
      data = JSON.parse(raw);
    } catch (e) {
      return; // فایل هنوز کامل نوشته نشده یا معتبر نیست
    }
    if (!data || !Array.isArray(data.nodes)) return;

    let changed = false;
    const usedNames = new Set(this.app.vault.getMarkdownFiles().map((f) => f.path.toLowerCase()));
    const nodeMap = this.getNodeMapForCanvas(path);
    let nodeMapChanged = false;

    if (!opts.skipCardConvert) {
      // مرحله ۱: تبدیل کارت‌های متنی به نوت (یا هم‌گام‌سازی با نوتِ قبلاً ساخته‌شده)
      for (const node of data.nodes) {
        if (node.type === 'text' && typeof node.text === 'string') {
          const result = await this.resolveTextNode(node, file, nodeMap, usedNames);
          if (result.changed) changed = true;
          if (result.mapChanged) nodeMapChanged = true;
        }
      }

      // پاک‌سازی ورودی‌های نگاشت که دیگر روی کانواس وجود ندارند
      const currentNodeIds = new Set(data.nodes.map((n) => n.id));
      for (const id of Object.keys(nodeMap)) {
        if (!currentNodeIds.has(id)) {
          delete nodeMap[id];
          nodeMapChanged = true;
        }
      }

      // مرحله ۲: اگر سطر اول یک نوت تغییر کرده، نام فایل را هم‌گام کن
      if (this.settings.syncTitleWithFirstLine) {
        for (const node of data.nodes) {
          if (node.type === 'file' && node.file) {
            const renamed = await this.maybeRenameToMatchFirstLine(node, usedNames);
            if (renamed) {
              changed = true;
              if (nodeMap[node.id]) {
                nodeMap[node.id] = node.file;
                nodeMapChanged = true;
              }
            }
          }
        }
      }

      if (nodeMapChanged) await this.saveSettings();
    }

    if (!opts.skipEdgeLinks) {
      // مرحله ۳: نگاشت شناسه‌ی نود -> مسیر فایل
      const idToFile = new Map();
      for (const node of data.nodes) {
        if (node.type === 'file' && node.file) idToFile.set(node.id, node.file);
      }

      // مرحله ۴: گروه‌بندی پیکان‌ها بر اساس نوت مبدأ
      const bySource = new Map();
      for (const edge of data.edges || []) {
        const sourcePath = idToFile.get(edge.fromNode);
        const targetPath = idToFile.get(edge.toNode);
        if (!sourcePath || !targetPath) continue;
        const label = (edge.label || '').trim();
        if (!label && !this.settings.includeUnlabeledEdges) continue;
        if (!bySource.has(sourcePath)) bySource.set(sourcePath, []);
        bySource.get(sourcePath).push({ label, targetPath });
      }

      // مرحله ۵: به‌روزرسانی بلوک لینک‌ها در متن هر نوت مبدأ (و پاک‌سازی نوت‌هایی که دیگر ارتباطی ندارند)
      const allNotePaths = new Set(idToFile.values());
      for (const notePath of allNotePaths) {
        await this.updateNoteLinksBlock(notePath, bySource.get(notePath) || []);
      }
    }

    // مرحله ۶: اگر ساختار خود کانواس تغییر کرد (تبدیل/تغییرنام)، فایل .canvas را بازنویسی کن
    if (changed) {
      const newRaw = JSON.stringify(data, null, 2);
      this.lastWrittenCanvasContent.set(path, newRaw);
      await this.app.vault.modify(file, newRaw);
    }
  }

  getNodeMapForCanvas(canvasPath) {
    if (!this.settings.nodeFileMap[canvasPath]) this.settings.nodeFileMap[canvasPath] = {};
    return this.settings.nodeFileMap[canvasPath];
  }

  // این تابع یا نوتِ تازه می‌سازد، یا اگر این کارت قبلاً تبدیل شده (طبق نگاشت ماندگار) فقط
  // محتوای همان نوتِ قبلی را با متن تازه‌ی کارت هم‌گام می‌کند. این کار جلوی ساخت نوتِ تکراری
  // را می‌گیرد وقتی ویوی زنده‌ی کانواس کارت را دوباره به‌صورت متنی بازمی‌نویسد.
  async resolveTextNode(node, canvasFile, nodeMap, usedNames) {
    const text = node.text;
    const existingPath = nodeMap[node.id];

    if (existingPath) {
      const existingFile = this.app.vault.getAbstractFileByPath(existingPath);
      if (existingFile instanceof TFile) {
        let currentContent = null;
        try {
          currentContent = await this.app.vault.read(existingFile);
        } catch (e) {
          // نادیده گرفته می‌شود، پایین‌تر بازنویسی می‌کنیم
        }
        if (currentContent !== text) {
          try {
            await this.app.vault.modify(existingFile, text);
          } catch (e) {
            console.error('Canvas Card Linker: به‌روزرسانی نوت ناموفق بود', e);
          }
        }
        node.type = 'file';
        node.file = existingPath;
        delete node.text;
        return { changed: true, mapChanged: false };
      }
      // نوتِ قبلی دیگر روی دیسک وجود ندارد (مثلاً کاربر حذفش کرده)؛ از نو می‌سازیم
    }

    const firstLine = (text.split('\n')[0] || '').trim();
    const title = this.sanitizeFileName(firstLine) || `کارت بدون عنوان ${String(node.id).slice(0, 6)}`;
    const folder = this.getTargetFolder(canvasFile);
    const filePath = this.buildUniquePath(folder, title, usedNames);

    try {
      const createdFile = await this.app.vault.create(filePath, text);
      usedNames.add(createdFile.path.toLowerCase());
    } catch (e) {
      console.error('Canvas Card Linker: ساخت نوت ناموفق بود', e);
      return { changed: false, mapChanged: false };
    }

    nodeMap[node.id] = filePath;
    delete node.text;
    node.type = 'file';
    node.file = filePath;
    return { changed: true, mapChanged: true };
  }

  async maybeRenameToMatchFirstLine(node, usedNames) {
    const tfile = this.app.vault.getAbstractFileByPath(node.file);
    if (!tfile || !(tfile instanceof TFile) || tfile.extension !== 'md') return false;

    let content;
    try {
      content = await this.app.vault.read(tfile);
    } catch (e) {
      return false;
    }

    const firstLine = (content.split('\n')[0] || '').trim();
    const desiredTitle = this.sanitizeFileName(firstLine);
    if (!desiredTitle) return false;

    const folder = tfile.parent ? tfile.parent.path : '';
    const tempUsed = new Set(usedNames);
    tempUsed.delete(tfile.path.toLowerCase());
    const newPath = this.buildUniquePath(folder, desiredTitle, tempUsed);

    if (newPath === tfile.path) return false; // نامی که الان دارد همین‌طوری هم درست است

    try {
      // renameFile به‌طور خودکار همه‌ی لینک‌های ویکی به این نوت را در کل گنجینه هم اصلاح می‌کند
      await this.app.fileManager.renameFile(tfile, newPath);
    } catch (e) {
      console.error('Canvas Card Linker: تغییر نام نوت ناموفق بود', e);
      return false;
    }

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

  sanitizeFileName(name) {
    if (!name) return '';
    let clean = name
      .replace(/[\\/:*?"<>|#]/g, '')
      .replace(/\[\[|\]\]/g, '')
      .trim();
    if (clean.length > 100) clean = clean.slice(0, 100).trim();
    return clean;
  }

  async updateNoteLinksBlock(notePath, edgesForNote) {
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
    const blockRegex = new RegExp(`\\n?${this.escapeRegex(startMarker)}[\\s\\S]*?${this.escapeRegex(endMarker)}\\n?`);

    const lines = edgesForNote
      .map(({ label, targetPath }) => {
        const targetFile = this.app.vault.getAbstractFileByPath(targetPath);
        if (!targetFile) return null;
        // fileToLinktext کوتاه‌ترین/درست‌ترین شکل لینک را طبق تنظیمات خود کاربر برمی‌گرداند
        const linktext = this.app.metadataCache.fileToLinktext(targetFile, tfile.path, false);
        return label ? `${label}: [[${linktext}]]` : `[[${linktext}]]`;
      })
      .filter(Boolean);

    let newContent;
    if (lines.length === 0) {
      if (!blockRegex.test(content)) return; // چیزی برای حذف نیست
      newContent = content.replace(blockRegex, '\n');
    } else {
      const block = `${startMarker}\n${this.settings.linksHeading}\n${lines.join('\n')}\n${endMarker}`;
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

class CanvasCardLinkerSettingTab extends PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display() {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.createEl('h2', { text: 'تنظیمات Canvas Card Linker' });

    containerEl.createEl('p', {
      text:
        'یک آیکون هم در نوار کناری (ribbon) اضافه شده که با کلیک روی آن، منویی شامل «پردازش الان»، «تعیین شورتکات» و همین سوییچ‌های زیر باز می‌شود. اگر برای دستور پردازش هیچ شورتکاتی تنظیم نشده باشد (مثلاً حذفش کرده باشید)، پلاگین برای اینکه از کار نیفتد، به‌طور موقت هر دو گزینه‌ی زیر را خودکار در نظر می‌گیرد، حتی اگر این‌جا خاموش باشند.',
      cls: 'setting-item-description',
    });

    new Setting(containerEl)
      .setName('تبدیل خودکار کارت به نوت')
      .setDesc('پیش‌فرض خاموش. اگر روشن کنید، کمی بعد از تمام‌شدنِ تایپ در یک کارتِ جدید، خودکار به نوت تبدیل می‌شود. توصیه می‌شود خاموش بماند و به‌جایش از شورتکات Ctrl+F12 (مک: Cmd+F12) استفاده کنید تا هیچ‌وقت وسط کار چیزی خودش‌به‌خود تغییر نکند.')
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.autoConvertCards).onChange(async (value) => {
          this.plugin.settings.autoConvertCards = value;
          await this.plugin.saveSettings();
        })
      );

    new Setting(containerEl)
      .setName('درج خودکار لینکِ برچسبِ پیکان‌ها')
      .setDesc('پیش‌فرض خاموش. چون همین‌طور که برچسبِ یک پیکان را تایپ می‌کنید هم فایل کانواس تغییر می‌کند، روشن‌کردن این گزینه باعث می‌شود ویوی زنده مجبور شود دوباره لود شود و نوشتن‌تان بپرد. توصیه می‌شود خاموش بماند و به‌جایش بعد از تمام‌شدن نوشتنِ برچسب، شورتکات Ctrl+F12 (مک: Cmd+F12) را بزنید.')
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.autoProcessLinks).onChange(async (value) => {
          this.plugin.settings.autoProcessLinks = value;
          await this.plugin.saveSettings();
        })
      );

    new Setting(containerEl)
      .setName('پوشه نوت‌های جدید')
      .setDesc('اگر خالی بگذارید، نوت جدید در همان پوشه‌ای ساخته می‌شود که فایل کانواس در آن قرار دارد.')
      .addText((text) =>
        text
          .setPlaceholder('مثلاً: نوت‌ها/کانواس')
          .setValue(this.plugin.settings.newNotesFolder)
          .onChange(async (value) => {
            this.plugin.settings.newNotesFolder = value;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName('نمایش ارتباط‌های بدون برچسب')
      .setDesc('اگر روی یک پیکان چیزی ننوشته باشید، باز هم آن ارتباط به‌صورت [[نوت مقصد]] در نوت مبدأ درج شود.')
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.includeUnlabeledEdges).onChange(async (value) => {
          this.plugin.settings.includeUnlabeledEdges = value;
          await this.plugin.saveSettings();
        })
      );

    new Setting(containerEl)
      .setName('همگام‌سازی نام نوت با سطر اول')
      .setDesc('اگر بعداً سطر اول یک نوت را تغییر دهید، نام فایل هم خودکار به‌روزرسانی می‌شود (لینک‌های مرتبط در کل گنجینه هم خودکار اصلاح می‌شوند).')
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.syncTitleWithFirstLine).onChange(async (value) => {
          this.plugin.settings.syncTitleWithFirstLine = value;
          await this.plugin.saveSettings();
        })
      );

    new Setting(containerEl)
      .setName('زمان تأخیر پردازش خودکار (میلی‌ثانیه)')
      .setDesc('پس از آخرین تغییر روی کانواس، این‌قدر صبر می‌کند تا مطمئن شود ویرایش تمام شده، سپس (طبق دو سوییچ بالا) پردازش می‌کند.')
      .addText((text) =>
        text.setValue(String(this.plugin.settings.debounceMs)).onChange(async (value) => {
          const num = parseInt(value, 10);
          if (!isNaN(num) && num >= 200) {
            this.plugin.settings.debounceMs = num;
            await this.plugin.saveSettings();
          }
        })
      );

    new Setting(containerEl)
      .setName('عنوان بخش ارتباط‌ها')
      .setDesc('سرتیتری که بالای فهرست خودکار لینک‌ها در متن نوت درج می‌شود.')
      .addText((text) =>
        text.setValue(this.plugin.settings.linksHeading).onChange(async (value) => {
          this.plugin.settings.linksHeading = value || '## ارتباط‌ها';
          await this.plugin.saveSettings();
        })
      );
  }
}
