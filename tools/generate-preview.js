const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const puppeteer = require('puppeteer');

const previewThemes = ['dark', 'light'];
const previewColumns = 6;
const previewRows = 3;
const emptyCellPosition = 5;
const previewMarginPixels = 32;
const deviceScaleFactor = 2;
const viewport = { width: 1200, height: 800, deviceScaleFactor };
const shortcutsStorageKey = 'browser-homepage.shortcuts';
const gridSettingsStorageKey = 'browser-homepage.grid-settings';
const themeStorageKey = 'browser-homepage.theme';
const previewShortcuts = [
  { name: 'GitHub', url: 'https://github.com/', position: 0, iconFile: 'github.png' },
  { name: 'Steam', url: 'https://store.steampowered.com/', position: 1, iconFile: 'steam.png' },
  { name: 'Trello', url: 'https://trello.com/', position: 2, iconFile: 'trello.png' },
  { name: 'DerivadaDX', url: 'https://derivadadx.com/', position: 3, iconFile: 'derivadadx.png' },
  { name: 'WhatsApp', url: 'https://web.whatsapp.com/', position: 6, iconFile: 'whatsapp.png' },
  { name: 'p5.js', url: 'https://p5js.org/', position: 7, iconFile: 'p5js.png' },
  { name: 'Node.js', url: 'https://nodejs.org/', position: 8, iconFile: 'nodejs.png' },
  { name: 'Go', url: 'https://go.dev/', position: 9, iconFile: 'go.png' },
  { name: 'Neovim', url: 'https://neovim.io/', position: 10, iconFile: 'neovim.png' },
  { name: 'Wikipedia', url: 'https://www.wikipedia.org/', position: 12, iconFile: 'wikipedia.png' },
  { name: 'YouTube', url: 'https://www.youtube.com/', position: 13, iconFile: 'youtube.png' },
  { name: 'Gmail', url: 'https://mail.google.com/', position: 14, iconFile: 'gmail.png' },
];

generatePreview().catch(error => {
  console.error(error);
  process.exitCode = 1;
});

async function generatePreview() {
  const previewPaths = resolvePreviewPaths();
  const shortcutsWithIcons = loadShortcutIcons(previewShortcuts, previewPaths.iconsDirectory);

  buildApplication(previewPaths.projectRoot);

  const browser = await puppeteer.launch();

  try {
    const page = await openApplicationPage(browser, previewPaths.applicationUrl);

    for (const theme of previewThemes) {
      await storePreviewState(page, shortcutsWithIcons, theme);
      await reloadApplication(page);
      await openContextMenuWithThemeSubmenu(page);

      const screenshotClip = await measurePreviewArea(page);
      const outputPath = resolveThemeOutputPath(previewPaths.docsDirectory, theme);

      await capturePreview(page, screenshotClip, outputPath);
      console.log(`Generated ${outputPath}`);
    }
  } finally {
    await browser.close();
  }
}

function resolvePreviewPaths() {
  const projectRoot = path.resolve(__dirname, '..');
  const outputIndexPath = path.join(projectRoot, 'dist', 'index.html');
  const applicationUrl = pathToFileURL(outputIndexPath).href;
  const docsDirectory = path.join(projectRoot, 'docs');
  const iconsDirectory = path.join(__dirname, 'preview-icons');
  const previewPaths = { projectRoot, applicationUrl, docsDirectory, iconsDirectory };
  return previewPaths;
}

function buildApplication(projectRoot) {
  const buildScriptPath = path.join(projectRoot, 'tools', 'build.js');

  execFileSync(process.execPath, [buildScriptPath], { stdio: 'inherit' });
}

async function openApplicationPage(browser, applicationUrl) {
  const page = await browser.newPage();

  await page.setViewport(viewport);
  await page.goto(applicationUrl);
  return page;
}

function loadShortcutIcons(shortcuts, iconsDirectory) {
  const shortcutsWithIcons = shortcuts.map(shortcut => {
    const { iconFile, ...storedShortcut } = shortcut;
    const iconPath = path.join(iconsDirectory, iconFile);
    const iconDataUrl = createPngDataUrl(iconPath);
    const shortcutWithIcon = { ...storedShortcut, iconDataUrl, iconSource: 'upload' };
    return shortcutWithIcon;
  });
  return shortcutsWithIcons;
}

function createPngDataUrl(iconPath) {
  const iconContent = fs.readFileSync(iconPath);
  const encodedIcon = iconContent.toString('base64');
  const iconDataUrl = `data:image/png;base64,${encodedIcon}`;
  return iconDataUrl;
}

async function storePreviewState(page, shortcuts, theme) {
  const serializedShortcuts = JSON.stringify(shortcuts);
  const gridSettings = { columns: previewColumns, rows: previewRows };
  const serializedGridSettings = JSON.stringify(gridSettings);
  const storageEntries = [
    [shortcutsStorageKey, serializedShortcuts],
    [gridSettingsStorageKey, serializedGridSettings],
    [themeStorageKey, theme],
  ];

  await page.evaluate(entries => {
    localStorage.clear();
    for (const [key, value] of entries) {
      localStorage.setItem(key, value);
    }
  }, storageEntries);
}

async function reloadApplication(page) {
  await page.reload();
  await page.waitForSelector('#shortcut-grid .shortcut');
  await page.evaluate(async () => {
    const iconImages = Array.from(document.images);
    const iconDecodes = iconImages.map(image => image.decode().catch(() => null));
    await Promise.all(iconDecodes);
    await document.fonts.ready;
  });
}

async function openContextMenuWithThemeSubmenu(page) {
  const emptyCellCenter = await resolveEmptyCellCenter(page);

  await page.mouse.click(emptyCellCenter.x, emptyCellCenter.y, { button: 'right' });

  const themeTrigger = await page.$('#theme-trigger');

  await themeTrigger.hover();
  await page.waitForSelector('#theme-menu:not([hidden])');
}

async function resolveEmptyCellCenter(page) {
  const gridBounds = await readElementBounds(page, '#shortcut-grid');
  const cellWidth = 70;
  const cellHeight = 80;
  const columnGap = 5;
  const columnIndex = emptyCellPosition % previewColumns;
  const rowIndex = Math.floor(emptyCellPosition / previewColumns);
  const cellLeft = gridBounds.x + columnIndex * (cellWidth + columnGap);
  const cellTop = gridBounds.y + rowIndex * cellHeight;
  const emptyCellCenter = { x: cellLeft + cellWidth / 2, y: cellTop + cellHeight / 2 };
  return emptyCellCenter;
}

async function measurePreviewArea(page) {
  const shortcutBounds = await readElementBounds(page, '#shortcut-grid .shortcut');
  const contextMenuBounds = await readElementBounds(page, '#shortcut-context-menu');
  const themeMenuBounds = await readElementBounds(page, '#theme-menu');
  const lastShortcutBounds = await readLastShortcutBounds(page);
  const contentLeft = Math.min(shortcutBounds.x, contextMenuBounds.x);
  const contentTop = Math.min(shortcutBounds.y, contextMenuBounds.y);
  const contentRight = Math.max(
    themeMenuBounds.x + themeMenuBounds.width,
    contextMenuBounds.x + contextMenuBounds.width
  );
  const contentBottom = Math.max(
    lastShortcutBounds.y + lastShortcutBounds.height,
    contextMenuBounds.y + contextMenuBounds.height,
    themeMenuBounds.y + themeMenuBounds.height
  );
  const clipLeft = Math.max(0, Math.floor(contentLeft - previewMarginPixels));
  const clipTop = Math.max(0, Math.floor(contentTop - previewMarginPixels));
  const clipRight = Math.ceil(contentRight + previewMarginPixels);
  const clipBottom = Math.ceil(contentBottom + previewMarginPixels);
  const screenshotClip = { x: clipLeft, y: clipTop, width: clipRight - clipLeft, height: clipBottom - clipTop };
  return screenshotClip;
}

async function readLastShortcutBounds(page) {
  const lastShortcutBounds = await page.$$eval('#shortcut-grid .shortcut', shortcutElements => {
    const bottoms = shortcutElements.map(element => element.getBoundingClientRect());
    const lowestBounds = bottoms.reduce((lowest, bounds) => (bounds.bottom > lowest.bottom ? bounds : lowest));
    const serializableBounds = { y: lowestBounds.y, height: lowestBounds.height };
    return serializableBounds;
  });
  return lastShortcutBounds;
}

async function readElementBounds(page, selector) {
  const elementBounds = await page.$eval(selector, element => {
    const bounds = element.getBoundingClientRect();
    const serializableBounds = { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height };
    return serializableBounds;
  });
  return elementBounds;
}

function resolveThemeOutputPath(docsDirectory, theme) {
  const outputFileName = `browser-homepage-${theme}.webp`;
  const outputPath = path.join(docsDirectory, outputFileName);
  return outputPath;
}

async function capturePreview(page, screenshotClip, outputPath) {
  const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'browser-homepage-preview-'));
  const pngPath = path.join(temporaryDirectory, 'preview.png');

  try {
    await page.screenshot({ path: pngPath, clip: screenshotClip });
    convertToLosslessWebp(pngPath, outputPath);
  } finally {
    fs.rmSync(temporaryDirectory, { recursive: true, force: true });
  }
}

function convertToLosslessWebp(pngPath, outputPath) {
  const magickArguments = [pngPath, '-define', 'webp:lossless=true', outputPath];

  execFileSync('magick', magickArguments);
}
