const fs = require('node:fs');
const path = require('node:path');
const components = require('./components');

const stylesSlot = '<app-styles></app-styles>';
const scriptsSlot = '<app-scripts></app-scripts>';

build();

function build() {
  const buildPaths = resolveBuildPaths();
  const sourceHtml = loadSourceHtml(buildPaths.sourceIndexPath);

  prepareOutputDirectory(buildPaths.outputDirectory);

  const componentsBuildResult = buildComponents(components, buildPaths.projectRoot, buildPaths.outputDirectory);
  const htmlWithStyles = insertComponentStyles(sourceHtml, componentsBuildResult.styleTags);
  const htmlWithComponents = insertComponentMarkup(htmlWithStyles, componentsBuildResult.markupEntries);
  const generatedHtml = insertComponentScripts(htmlWithComponents, componentsBuildResult.scriptTags);

  copyStaticAssets(buildPaths);
  includeLicenseNotices(buildPaths);
  writeGeneratedHtml(buildPaths.outputIndexPath, generatedHtml);
}

function resolveBuildPaths() {
  const projectRoot = path.resolve(__dirname, '..');
  const sourceIndexPath = path.join(projectRoot, 'src', 'index.html');
  const outputDirectory = path.join(projectRoot, 'dist');
  const outputIndexPath = path.join(outputDirectory, 'index.html');
  const faviconSourcePath = path.join(projectRoot, 'src', 'favicon.ico');
  const faviconOutputPath = path.join(outputDirectory, 'favicon.ico');
  const globalStyleSourcePath = path.join(projectRoot, 'src', 'styles.css');
  const globalStyleOutputPath = path.join(outputDirectory, 'styles.css');
  const licenseSourcePath = path.join(projectRoot, 'LICENSE');
  const licenseOutputPath = path.join(outputDirectory, 'LICENSE');
  const noticeOutputPath = path.join(outputDirectory, 'NOTICE.txt');
  const buildPaths = {
    projectRoot,
    sourceIndexPath,
    outputDirectory,
    outputIndexPath,
    faviconSourcePath,
    faviconOutputPath,
    globalStyleSourcePath,
    globalStyleOutputPath,
    licenseSourcePath,
    licenseOutputPath,
    noticeOutputPath,
  };

  return buildPaths;
}

function loadSourceHtml(sourceIndexPath) {
  const sourceHtml = fs.readFileSync(sourceIndexPath, 'utf8');
  return sourceHtml;
}

function prepareOutputDirectory(outputDirectory) {
  fs.rmSync(outputDirectory, { recursive: true, force: true });
  fs.mkdirSync(outputDirectory, { recursive: true });
}

function buildComponents(componentDefinitions, projectRoot, outputDirectory) {
  const markupEntries = [];
  const styleTags = [];
  const scriptTags = [];

  for (const component of componentDefinitions) {
    const componentBuildResult = buildComponent(component, projectRoot, outputDirectory);

    markupEntries.push(componentBuildResult.markupEntry);
    styleTags.push(componentBuildResult.styleTag);

    scriptTags.push(...componentBuildResult.scriptTags);
  }

  const componentsBuildResult = {
    markupEntries,
    styleTags,
    scriptTags,
  };
  return componentsBuildResult;
}

function buildComponent(component, projectRoot, outputDirectory) {
  const componentOutputDirectory = path.join(outputDirectory, 'components', component.id);
  const markupEntry = loadComponentMarkup(component, projectRoot);

  prepareComponentOutputDirectory(componentOutputDirectory);

  const styleTag = buildComponentStyle(component, projectRoot, componentOutputDirectory);
  const scriptTags = buildComponentScripts(component, projectRoot, componentOutputDirectory);

  copyComponentAssets(component, projectRoot, componentOutputDirectory);

  const componentBuildResult = {
    markupEntry,
    styleTag,
    scriptTags,
  };

  return componentBuildResult;
}

function loadComponentMarkup(component, projectRoot) {
  const componentMarkupPath = path.join(projectRoot, component.html);
  const loadedComponentMarkup = fs.readFileSync(componentMarkupPath, 'utf8');
  const componentMarkupEntry = {
    slot: component.slot,
    markup: loadedComponentMarkup,
  };

  return componentMarkupEntry;
}

function prepareComponentOutputDirectory(componentOutputDirectory) {
  fs.mkdirSync(componentOutputDirectory, { recursive: true });
}

function buildComponentStyle(component, projectRoot, componentOutputDirectory) {
  const cssFileName = `${component.id}.css`;
  const componentStylePath = path.join(projectRoot, component.css);
  const componentStyleOutputPath = path.join(componentOutputDirectory, cssFileName);
  const componentStyleTag = `<link rel="stylesheet" href="./components/${component.id}/${cssFileName}" />`;

  fs.copyFileSync(componentStylePath, componentStyleOutputPath);

  return componentStyleTag;
}

function buildComponentScripts(component, projectRoot, componentOutputDirectory) {
  const componentScripts = component.scripts || [];
  const componentScriptTags = [];

  for (const componentScript of componentScripts) {
    const componentScriptTag = buildComponentScript(component, componentScript, projectRoot, componentOutputDirectory);
    componentScriptTags.push(componentScriptTag);
  }

  return componentScriptTags;
}

function buildComponentScript(component, componentScript, projectRoot, componentOutputDirectory) {
  const scriptFileName = path.basename(componentScript);
  const componentScriptPath = path.join(projectRoot, componentScript);
  const componentScriptOutputPath = path.join(componentOutputDirectory, scriptFileName);
  const componentScriptTag = `<script src="./components/${component.id}/${scriptFileName}"></script>`;

  fs.copyFileSync(componentScriptPath, componentScriptOutputPath);

  return componentScriptTag;
}

function copyComponentAssets(component, projectRoot, componentOutputDirectory) {
  const componentAssets = component.assets || [];

  for (const componentAsset of componentAssets) {
    const componentAssetSourcePath = path.join(projectRoot, componentAsset);
    const componentAssetFileName = path.basename(componentAsset);
    const componentAssetOutputPath = path.join(componentOutputDirectory, componentAssetFileName);

    fs.copyFileSync(componentAssetSourcePath, componentAssetOutputPath);
  }
}

function insertComponentStyles(sourceHtml, styleTags) {
  const joinedStyleTags = styleTags.join('\n    ');
  const htmlWithStyles = replaceSlot(sourceHtml, stylesSlot, joinedStyleTags);
  return htmlWithStyles;
}

function insertComponentMarkup(html, componentMarkupEntries) {
  let htmlWithComponents = html;

  for (const componentMarkupEntry of componentMarkupEntries) {
    const htmlWithCurrentComponent = replaceSlot(
      htmlWithComponents,
      componentMarkupEntry.slot,
      componentMarkupEntry.markup
    );
    htmlWithComponents = htmlWithCurrentComponent;
  }

  return htmlWithComponents;
}

function insertComponentScripts(html, scriptTags) {
  const joinedScriptTags = scriptTags.join('\n    ');
  const htmlWithScripts = replaceSlot(html, scriptsSlot, joinedScriptTags);
  return htmlWithScripts;
}

function copyStaticAssets(buildPaths) {
  fs.copyFileSync(buildPaths.faviconSourcePath, buildPaths.faviconOutputPath);
  fs.copyFileSync(buildPaths.globalStyleSourcePath, buildPaths.globalStyleOutputPath);
}

function includeLicenseNotices(buildPaths) {
  const notice = `Browser Homepage
Copyright (c) 2025-2026 Iván Fernández (DerivadaDX)

Licencia: GNU GPL versión 3 exclusivamente (GPL-3.0-only). Véase LICENSE.
Código fuente: https://github.com/DerivadaDX/browser-homepage
Íconos de Lucide y Feather: véase components/shortcuts/lucide-LICENSE.txt.
`;

  fs.copyFileSync(buildPaths.licenseSourcePath, buildPaths.licenseOutputPath);
  fs.writeFileSync(buildPaths.noticeOutputPath, notice);
}

function writeGeneratedHtml(outputIndexPath, generatedHtml) {
  fs.writeFileSync(outputIndexPath, generatedHtml);
}

function replaceSlot(html, slot, content) {
  const splitHtml = html.split(slot);
  const occurrences = splitHtml.length - 1;

  if (occurrences !== 1) {
    const errorMessage = `Expected exactly one ${slot} slot, found ${occurrences}.`;
    const slotOccurrenceError = new Error(errorMessage);
    throw slotOccurrenceError;
  }

  const replacedHtml = html.replace(slot, content);
  return replacedHtml;
}
