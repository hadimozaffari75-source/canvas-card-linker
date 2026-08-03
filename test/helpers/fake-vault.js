'use strict';

const path = require('path');
const { TFile } = require(path.join(__dirname, '..', 'mocks', 'obsidian.js'));

function makeTFile(filePath, content) {
  const file = new TFile();
  const slash = filePath.lastIndexOf('/');
  file.path = filePath;
  file.name = slash === -1 ? filePath : filePath.slice(slash + 1);
  const dot = file.name.lastIndexOf('.');
  file.basename = dot === -1 ? file.name : file.name.slice(0, dot);
  file.extension = dot === -1 ? '' : file.name.slice(dot + 1);
  file.parent = slash === -1 ? null : { path: filePath.slice(0, slash) };
  file._content = content;
  return file;
}

// A minimal in-memory stand-in for Obsidian's app.vault / app.fileManager / app.metadataCache,
// just enough to exercise the plugin's file-touching methods without a real vault.
function createFakeApp(initialFiles = {}) {
  const filesByPath = new Map();
  for (const [filePath, content] of Object.entries(initialFiles)) {
    filesByPath.set(filePath, makeTFile(filePath, content));
  }

  const renameLog = [];

  const vault = {
    getAbstractFileByPath(filePath) {
      return filesByPath.get(filePath) || null;
    },
    async read(tfile) {
      return tfile._content;
    },
    async modify(tfile, content) {
      tfile._content = content;
    },
    async create(filePath, content) {
      const file = makeTFile(filePath, content);
      filesByPath.set(filePath, file);
      return file;
    },
    getMarkdownFiles() {
      return [...filesByPath.values()].filter((f) => f.extension === 'md');
    },
  };

  const fileManager = {
    async renameFile(tfile, newPath) {
      const oldPath = tfile.path;
      filesByPath.delete(oldPath);
      const renamed = makeTFile(newPath, tfile._content);
      filesByPath.set(newPath, renamed);
      // Real Obsidian mutates the caller's TFile reference in place rather than replacing it.
      Object.assign(tfile, renamed);
      renameLog.push({ from: oldPath, to: newPath });
    },
  };

  const metadataCache = {
    fileToLinktext(targetFile) {
      return targetFile.basename;
    },
  };

  return { app: { vault, fileManager, metadataCache }, renameLog, filesByPath };
}

module.exports = { createFakeApp, makeTFile };
