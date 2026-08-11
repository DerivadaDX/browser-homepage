#!/usr/bin/env bash

main() {
  set -euo pipefail

  repository_directory="$(resolve_repository_directory)"
  enter_repository "$repository_directory"

  validate_current_branch
  validate_clean_worktree
  validate_github_cli
  validate_zip_cli
  fetch_remote_tags
  validate_head_is_untagged
  validate_commits_since_latest_tag

  generate_release_version
  validate_release_changes

  release_version="$(load_release_version)"
  release_tag="$(build_release_tag "$release_version")"
  release_notes_file="$(create_release_notes_file)"
  release_artifact_directory="$(create_release_artifact_directory)"
  release_artifact_path="$(build_release_artifact_path "$release_artifact_directory" "$release_version")"
  build_output_directory="$(resolve_build_output_directory "$repository_directory")"
  trap 'remove_temporary_release_files "$release_notes_file" "$release_artifact_directory"' EXIT

  extract_release_notes "$release_version" "$release_notes_file"
  validate_release_tag_is_available "$release_tag"
  build_release_artifact "$build_output_directory" "$release_artifact_path"
  publish_release "$release_tag" "$release_notes_file" "$release_artifact_path"
  report_published_release "$release_tag"
}

resolve_repository_directory() {
  local script_path
  local script_directory
  local repository_directory

  script_path="${BASH_SOURCE[0]}"
  script_directory="$(dirname "$script_path")"
  repository_directory="$(cd "$script_directory/.." && pwd)"

  printf '%s\n' "$repository_directory"
}

enter_repository() {
  local repository_directory="$1"

  cd "$repository_directory"
}

fail() {
  echo "$1" >&2
  exit 1
}

validate_current_branch() {
  local current_branch

  current_branch="$(git branch --show-current)"
  if [[ "$current_branch" != "main" ]]; then
    fail "Este script debe ejecutarse desde la rama main"
  fi
}

validate_clean_worktree() {
  if ! git diff --quiet || ! git diff --cached --quiet; then
    fail "Hay cambios tracked sin commitear. Dejá el árbol limpio antes de hacer el release."
  fi
}

validate_github_cli() {
  if ! command -v gh >/dev/null 2>&1; then
    fail "GitHub CLI (gh) no está instalado"
  fi

  if ! gh auth status >/dev/null 2>&1; then
    fail "GitHub CLI (gh) no está autenticado"
  fi
}

validate_zip_cli() {
  if ! command -v zip >/dev/null 2>&1; then
    fail "El comando zip no está instalado"
  fi
}

fetch_remote_tags() {
  git fetch --tags origin
}

validate_head_is_untagged() {
  local head_tag

  head_tag="$(git tag --points-at HEAD --list 'v*' | head -n 1)"
  if [[ -n "$head_tag" ]]; then
    fail "HEAD ya tiene el tag $head_tag"
  fi
}

validate_commits_since_latest_tag() {
  local latest_tag
  local commits_since_latest_tag

  latest_tag="$(git tag --list 'v*' --sort=-version:refname | head -n 1)"
  if [[ -n "$latest_tag" ]]; then
    commits_since_latest_tag="$(git rev-list "${latest_tag}..HEAD" --max-count=1)"
    if [[ -z "$commits_since_latest_tag" ]]; then
      fail "No hay commits nuevos desde $latest_tag"
    fi
  fi
}

generate_release_version() {
  npm run version
}

validate_release_changes() {
  if git diff --quiet -- package.json package-lock.json CHANGELOG.md; then
    fail "npm run version no produjo cambios de release"
  fi
}

load_release_version() {
  local release_version

  release_version="$(node -p "require('./package.json').version")"
  printf '%s\n' "$release_version"
}

build_release_tag() {
  local release_version="$1"
  local release_tag

  release_tag="v${release_version}"
  printf '%s\n' "$release_tag"
}

resolve_build_output_directory() {
  local repository_directory="$1"
  local build_output_directory

  build_output_directory="${repository_directory}/dist"
  printf '%s\n' "$build_output_directory"
}

create_release_notes_file() {
  local release_notes_file

  release_notes_file="$(mktemp)"
  printf '%s\n' "$release_notes_file"
}

create_release_artifact_directory() {
  local release_artifact_directory

  release_artifact_directory="$(mktemp -d)"
  printf '%s\n' "$release_artifact_directory"
}

build_release_artifact_path() {
  local release_artifact_directory="$1"
  local release_version="$2"
  local release_artifact_filename
  local release_artifact_path

  release_artifact_filename="browser-homepage-v${release_version}.zip"
  release_artifact_path="${release_artifact_directory}/${release_artifact_filename}"
  printf '%s\n' "$release_artifact_path"
}

remove_temporary_release_files() {
  local release_notes_file="$1"
  local release_artifact_directory="$2"

  rm -f "$release_notes_file"
  rm -rf "$release_artifact_directory"
}

extract_release_notes() {
  local release_version="$1"
  local release_notes_file="$2"

  if ! node ./tools/extract-release-notes.js "$release_version" "$release_notes_file"; then
    fail "No se encontraron notas para la versión ${release_version} en CHANGELOG.md"
  fi
}

validate_release_tag_is_available() {
  local release_tag="$1"

  if git rev-parse --verify "refs/tags/${release_tag}" >/dev/null 2>&1; then
    fail "El tag ${release_tag} ya existe"
  fi
}

build_release_artifact() {
  local build_output_directory="$1"
  local release_artifact_path="$2"

  generate_build_output
  create_release_zip "$build_output_directory" "$release_artifact_path"
  validate_release_zip "$release_artifact_path"
}

generate_build_output() {
  npm run build
}

create_release_zip() {
  local build_output_directory="$1"
  local release_artifact_path="$2"

  (
    cd "$build_output_directory"
    zip -q -r "$release_artifact_path" .
  )
}

validate_release_zip() {
  local release_artifact_path="$1"

  if ! zip -T "$release_artifact_path" >/dev/null; then
    fail "El artifact de release no es un ZIP válido"
  fi
}

publish_release() {
  local release_tag="$1"
  local release_notes_file="$2"
  local release_artifact_path="$3"

  git add package.json package-lock.json CHANGELOG.md
  git commit -m "chore(release): ${release_tag}"
  git tag "$release_tag"
  git push origin main
  git push origin "$release_tag"
  gh release create "$release_tag" "$release_artifact_path" --title "$release_tag" --notes-file "$release_notes_file"
}

report_published_release() {
  local release_tag="$1"

  echo "Release ${release_tag} publicado"
}

main "$@"
