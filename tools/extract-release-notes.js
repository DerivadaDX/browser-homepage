const fs = require('node:fs');

main();

function main() {
  const releaseArguments = readReleaseArguments(process.argv);
  const changelogPath = 'CHANGELOG.md';
  const changelogContents = loadChangelog(changelogPath);
  const releaseNotes = extractReleaseNotes(changelogContents, releaseArguments.releaseVersion);

  ensureReleaseNotesExist(releaseNotes);

  const releaseNotesContents = formatReleaseNotes(releaseNotes);
  writeReleaseNotes(releaseArguments.outputPath, releaseNotesContents);
}

function readReleaseArguments(processArguments) {
  const releaseVersion = processArguments[2];
  const outputPath = processArguments[3];
  const releaseArguments = { releaseVersion, outputPath };
  return releaseArguments;
}

function loadChangelog(changelogPath) {
  const changelogContents = fs.readFileSync(changelogPath, 'utf8');
  return changelogContents;
}

function extractReleaseNotes(changelogContents, releaseVersion) {
  const changelogLines = changelogContents.split('\n');
  const targetHeading = createTargetHeading(releaseVersion);
  const releaseNotesStartIndex = findReleaseNotesStartIndex(changelogLines, targetHeading);

  if (releaseNotesStartIndex === -1) {
    return null;
  }

  const releaseNotesEndIndex = findReleaseNotesEndIndex(changelogLines, releaseNotesStartIndex);
  const releaseNoteLines = changelogLines.slice(releaseNotesStartIndex, releaseNotesEndIndex);
  const joinedReleaseNotes = releaseNoteLines.join('\n');
  const releaseNotes = joinedReleaseNotes.trim();
  return releaseNotes;
}

function createTargetHeading(releaseVersion) {
  const escapedVersion = releaseVersion.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const targetHeading = new RegExp(`^## (?:<small>)?\\[${escapedVersion}\\]`);
  return targetHeading;
}

function findReleaseNotesStartIndex(changelogLines, targetHeading) {
  const targetHeadingIndex = changelogLines.findIndex(line => {
    const isTargetHeading = targetHeading.test(line);
    return isTargetHeading;
  });
  const releaseNotesStartIndex = targetHeadingIndex === -1 ? -1 : targetHeadingIndex + 1;
  return releaseNotesStartIndex;
}

function findReleaseNotesEndIndex(changelogLines, releaseNotesStartIndex) {
  const versionHeading = /^## (?:<small>)?\[\d+\.\d+\.\d+(?:-[^\]]+)?\]/;
  const remainingChangelogLines = changelogLines.slice(releaseNotesStartIndex);
  const nextHeadingOffset = remainingChangelogLines.findIndex(line => {
    const isVersionHeading = versionHeading.test(line);
    return isVersionHeading;
  });
  const hasNextHeading = nextHeadingOffset !== -1;
  const nextHeadingIndex = releaseNotesStartIndex + nextHeadingOffset;
  const releaseNotesEndIndex = hasNextHeading ? nextHeadingIndex : changelogLines.length;
  return releaseNotesEndIndex;
}

function ensureReleaseNotesExist(releaseNotes) {
  const hasReleaseNotes = typeof releaseNotes === 'string' && releaseNotes.length > 0;

  if (!hasReleaseNotes) {
    process.exit(1);
  }
}

function formatReleaseNotes(releaseNotes) {
  const releaseNotesContents = `${releaseNotes}\n`;
  return releaseNotesContents;
}

function writeReleaseNotes(outputPath, releaseNotesContents) {
  fs.writeFileSync(outputPath, releaseNotesContents);
}
