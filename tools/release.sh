#!/usr/bin/env bash

set -euo pipefail

repo_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$repo_dir"

fail() {
  echo "$1" >&2
  exit 1
}

current_branch="$(git branch --show-current)"
if [[ "$current_branch" != "main" ]]; then
  fail "Este script debe ejecutarse desde la rama main"
fi

if ! git diff --quiet || ! git diff --cached --quiet; then
  fail "Hay cambios tracked sin commitear. Dejá el árbol limpio antes de hacer el release."
fi

if ! command -v gh >/dev/null 2>&1; then
  fail "GitHub CLI (gh) no está instalado"
fi

if ! gh auth status >/dev/null 2>&1; then
  fail "GitHub CLI (gh) no está autenticado"
fi

git fetch --tags origin

head_tag="$(git tag --points-at HEAD --list 'v*' | head -n 1)"
if [[ -n "$head_tag" ]]; then
  fail "HEAD ya tiene el tag $head_tag"
fi

last_tag="$(git tag --list 'v*' --sort=-version:refname | head -n 1)"
if [[ -n "$last_tag" ]]; then
  commits_since_last_tag="$(git rev-list "${last_tag}..HEAD" --max-count=1)"
  if [[ -z "$commits_since_last_tag" ]]; then
    fail "No hay commits nuevos desde $last_tag"
  fi
fi

npm run version

if git diff --quiet -- package.json package-lock.json CHANGELOG.md; then
  fail "npm run version no produjo cambios de release"
fi

release_version="$(node -p "require('./package.json').version")"
release_tag="v${release_version}"
release_notes_file="$(mktemp)"
trap 'rm -f "$release_notes_file"' EXIT

if ! node - "$release_version" "$release_notes_file" <<'NODE'
const fs = require('fs');

const releaseVersion = process.argv[2];
const outputPath = process.argv[3];
const changelogLines = fs.readFileSync('CHANGELOG.md', 'utf8').split('\n');
const escapedVersion = releaseVersion.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const targetHeading = new RegExp(`^## (?:<small>)?\\[${escapedVersion}\\]`);
const versionHeading = /^## (?:<small>)?\[\d+\.\d+\.\d+(?:-[^\]]+)?\]/;
const startIndex = changelogLines.findIndex((line) => targetHeading.test(line));

if (startIndex === -1) {
  process.exit(1);
}

const nextHeadingOffset = changelogLines.slice(startIndex + 1).findIndex((line) => versionHeading.test(line));
const endIndex = nextHeadingOffset === -1 ? changelogLines.length : startIndex + 1 + nextHeadingOffset;
const releaseNotes = changelogLines.slice(startIndex + 1, endIndex).join('\n').trim();

if (!releaseNotes) {
  process.exit(1);
}

fs.writeFileSync(outputPath, `${releaseNotes}\n`);
NODE
then
  fail "No se encontraron notas para la versión ${release_version} en CHANGELOG.md"
fi

if git rev-parse --verify "refs/tags/${release_tag}" >/dev/null 2>&1; then
  fail "El tag ${release_tag} ya existe"
fi

git add package.json package-lock.json CHANGELOG.md
git commit -m "chore(release): ${release_tag}"
git tag "$release_tag"
git push origin main
git push origin "$release_tag"
gh release create "$release_tag" --title "$release_tag" --notes-file "$release_notes_file"

echo "Release ${release_tag} publicado"
