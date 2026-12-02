#!/usr/bin/env bash
# =============================================================================
# HomeLab Info — release from this machine
# =============================================================================
# Replaces the old GitLab CI. Builds the multi-arch Docker images locally,
# pushes them to Docker Hub, then tags the release and publishes it on GitHub.
#
# Usage (see RELEASING.md):
#   scripts/release.sh                        # asks for the version, then asks to confirm
#   scripts/release.sh 1.0.0.22               # version given; still asks to confirm
#   scripts/release.sh 1.0.0.22-RC1           # release candidate (no :latest, GitHub pre-release)
#   scripts/release.sh --dry-run              # every check + both image builds, publishes nothing
#   scripts/release.sh 1.0.0.22 --yes         # no prompts (only when the owner explicitly approved)
#
# Options:
#   --notes FILE   Release notes to use instead of RELEASE_NOTES.md
#   --dry-run      Run every check and build both images, but change and push nothing
#   --yes          Skip the confirmation. Without a terminal, the version and --yes are required.
#
# Release notes: RELEASE_NOTES.md (repo root, committed) holds only the latest
# release's notes. Its first line must be "# vX" for the version being released,
# so stale notes are never published; that heading is dropped from the GitHub text.
#
# What a release does, in order (nothing leaves this machine until step 5):
#   1. Checks: on `develop`, clean tree, in sync with origin, tag unused, notes written
#      for this version, tools ready. Then shows a summary and asks to confirm, once.
#   2. Runs the backend tests and the frontend lint + build
#   3. Commits "chore: bump version to X" on develop (csproj x2, package.json/lock, manual)
#   4. Merges develop into main (--no-ff), tags vX, fast-forwards develop to that merge
#   5. Builds linux/amd64 + linux/arm64 images from that commit and pushes them:
#        gfountopoulos/homelabinfo:vX        gfountopoulos/homelabinfo-agent:vX
#        ...and :latest for full releases (never for -RC versions)
#   6. Pushes develop, main and the tag to origin
#   7. Creates the GitHub release (marked pre-release for -RC versions)
# If anything fails before step 6, origin is untouched; the script prints how to
# undo the local commit/merge/tag.
#
# Requires: git, docker with buildx (+ QEMU/binfmt for arm64), `docker login`
# to Docker Hub, gh (authenticated), dotnet SDK, node/npm.
# =============================================================================
set -Eeuo pipefail

HUB_APP="gfountopoulos/homelabinfo"
HUB_AGENT="gfountopoulos/homelabinfo-agent"
PLATFORMS="linux/amd64,linux/arm64"
BUILDER="multiarch-builder"

die()  { echo "❌ $*" >&2; exit 1; }

# Temporary build contexts, removed however the script ends.
BUILD_DIRS=()
cleanup() { if (( ${#BUILD_DIRS[@]} )); then rm -rf "${BUILD_DIRS[@]}"; fi; }
trap cleanup EXIT
step() { echo; echo "▶ $*"; }

# ── Arguments ────────────────────────────────────────────────────────────────
VERSION="" NOTES="" DRY_RUN=0 ASSUME_YES=0
while [[ $# -gt 0 ]]; do
  case "$1" in
    --notes)   NOTES="${2:-}"; shift 2 ;;
    --dry-run) DRY_RUN=1; shift ;;
    --yes)     ASSUME_YES=1; shift ;;
    -h|--help) sed -n '2,/^set -E/p' "$0" | sed '$d'; exit 0 ;;
    -*)        die "Unknown option: $1" ;;
    *)         [[ -z "$VERSION" ]] || die "Only one version may be given"; VERSION="$1"; shift ;;
  esac
done

if [[ -n "$NOTES" ]]; then
  [[ -f "$NOTES" ]] || die "Notes file '$NOTES' not found"
  NOTES="$(cd "$(dirname "$NOTES")" && pwd)/$(basename "$NOTES")"
fi

ROOT="$(git rev-parse --show-toplevel)"
cd "$ROOT"
NOTES="${NOTES:-$ROOT/RELEASE_NOTES.md}"
CURRENT="$(grep -oPm1 '(?<=<Version>)[^<]+' backend/HomeLabInfo.Api.csproj)"

if [[ -z "$VERSION" ]]; then
  [[ -t 0 ]] || die "No version given and no terminal to ask on. Pass it: scripts/release.sh 1.0.0.22"
  # Suggest the version the release notes were written for, else the next number.
  SUGGEST=""
  heading="$(grep -m1 -v '^[[:space:]]*$' "$NOTES" 2>/dev/null || true)"
  if [[ "$heading" =~ ^\#\ v([0-9]+\.[0-9]+\.[0-9]+\.[0-9]+(-RC[0-9]*)?)$ && "${BASH_REMATCH[1]}" != "$CURRENT" ]]; then
    SUGGEST="${BASH_REMATCH[1]}"
  elif [[ "$CURRENT" =~ ^([0-9]+\.[0-9]+\.[0-9]+\.)([0-9]+)$ ]]; then
    SUGGEST="${BASH_REMATCH[1]}$(( BASH_REMATCH[2] + 1 ))"
  fi
  echo "Current version: $CURRENT"
  read -r -p "Version to release${SUGGEST:+ [$SUGGEST]}: " VERSION
  VERSION="${VERSION:-$SUGGEST}"
  [[ -n "$VERSION" ]] || die "No version given"
fi

[[ "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+(-RC[0-9]*)?$ ]] \
  || die "Version must look like 1.0.0.21 or 1.0.0.21-RC1 (got '$VERSION')"
TAG="v$VERSION"
IS_RC=0; [[ "$VERSION" == *-RC* ]] && IS_RC=1

# ── 1. Preflight ─────────────────────────────────────────────────────────────
step "Preflight checks"
for tool in git docker dotnet npm gh; do command -v "$tool" >/dev/null || die "'$tool' is not installed"; done
docker buildx version >/dev/null 2>&1 || die "docker buildx is not available"

# A dry run publishes nothing, so state problems are only warnings there; a release stops.
require() { if [[ $DRY_RUN -eq 1 ]]; then echo "  ⚠ $1 (a real release would stop here)"; else die "$1"; fi; }

[[ "$(git branch --show-current)" == "develop" ]] || require "Not on the develop branch"
[[ -z "$(git status --porcelain)" ]] || require "Working tree is not clean; commit or stash first"

git fetch --quiet origin --tags
[[ "$(git rev-parse develop)" == "$(git rev-parse origin/develop)" ]] || require "develop is not in sync with origin/develop (pull or push first)"
git rev-parse --verify --quiet "refs/tags/$TAG" >/dev/null && die "Tag $TAG already exists"
git merge-base --is-ancestor origin/main develop || die "origin/main has commits that are not in develop; merge main into develop first"
if git rev-parse --verify --quiet refs/heads/main >/dev/null; then
  git merge-base --is-ancestor main origin/main || require "Local main has commits that are not on origin/main; push or drop them first"
fi

# Release notes: must exist, start with "# $TAG", and have text under that heading.
NOTES_BODY="$(mktemp)"; BUILD_DIRS+=("$NOTES_BODY")
NOTES_HEADING="$( [[ -f "$NOTES" ]] && grep -m1 -v '^[[:space:]]*$' "$NOTES" || true)"
if [[ ! -f "$NOTES" ]]; then
  require "Release notes not found: $NOTES"
elif [[ "$NOTES_HEADING" != "# $TAG" ]]; then
  require "$(basename "$NOTES") must start with '# $TAG' (found '${NOTES_HEADING:-nothing}'). Write this release's notes there first."
else
  # Everything after the heading, without leading blank lines.
  awk -v h="# $TAG" 'found { if (body || NF) { body = 1; print } } $0 == h && !found { found = 1 }' "$NOTES" > "$NOTES_BODY"
  [[ -s "$NOTES_BODY" ]] || require "$(basename "$NOTES") has no text under '# $TAG'"
fi
echo "  release notes: $(basename "$NOTES") ($(wc -l < "$NOTES_BODY") lines)"

echo "  current version: $CURRENT  →  new version: $VERSION"
[[ "$CURRENT" != "$VERSION" ]] || die "Version $VERSION is already set; pick the next one"

if [[ $DRY_RUN -eq 0 ]]; then
  gh auth status >/dev/null 2>&1 || die "gh is not logged in (run: gh auth login)"
  grep -q '"https://index.docker.io/v1/"' "${DOCKER_CONFIG:-$HOME/.docker}/config.json" 2>/dev/null \
    || die "Not logged in to Docker Hub (run: docker login)"
fi

# A docker-container builder is needed for multi-arch; create it once if missing.
if ! docker buildx inspect "$BUILDER" >/dev/null 2>&1; then
  echo "  creating buildx builder '$BUILDER'"
  docker buildx create --name "$BUILDER" --driver docker-container >/dev/null
fi
docker buildx inspect "$BUILDER" --bootstrap | grep -q 'linux/arm64' \
  || die "Builder '$BUILDER' cannot build linux/arm64. Install QEMU binfmt: docker run --privileged --rm tonistiigi/binfmt --install arm64"

# ── Confirmation (once, before anything slow or anything that changes state) ──
if [[ $DRY_RUN -eq 0 ]]; then
  echo
  echo "Ready to release $TAG (current $CURRENT):"
  echo "  • notes:  $(basename "$NOTES"), starting \"$(head -1 "$NOTES_BODY")\""
  echo "  • git:    bump commit on develop, merge into main, tag $TAG, push develop + main + tag"
  echo "  • images: $HUB_APP:$TAG, $HUB_AGENT:$TAG$([[ $IS_RC -eq 0 ]] && echo ', and :latest (what users pull)') (amd64 + arm64)"
  echo "  • github: release $TAG$([[ $IS_RC -eq 1 ]] && echo ' (pre-release)')"
  if [[ $ASSUME_YES -eq 0 ]]; then
    [[ -t 0 ]] || die "No terminal to confirm on. Pass --yes (only with the owner's explicit approval)"
    read -r -p "Publish $TAG? Tests and builds run first, then it publishes without asking again. [y/N] " answer
    [[ "$answer" =~ ^([Yy]|[Yy][Ee][Ss])$ ]] || die "Aborted; nothing was changed"
  fi
fi

# ── 2. Tests and builds ──────────────────────────────────────────────────────
step "Backend tests"
dotnet test backend/Tests/HomeLabInfo.Api.Tests.csproj --nologo -v quiet

step "Frontend lint + build"
(cd frontend && npm ci --no-audit --no-fund --loglevel=error && npm run lint && npm run build >/dev/null)

# ── Image build helper ───────────────────────────────────────────────────────
# Images are built from a clean export of a commit (like CI did), never from the working
# tree: local node_modules/.next/bin/obj must not end up in what users pull.
build_images() {  # $1 = "push" or "check", $2 = commit-ish to build
  local mode="$1" ref="$2" ctx app_tags agent_tags out
  ctx="$(mktemp -d)"
  BUILD_DIRS+=("$ctx")
  git archive "$ref" | tar -x -C "$ctx"
  echo "  building from a clean export of $ref ($(git rev-parse --short "$ref^{commit}"))"
  app_tags=(-t "$HUB_APP:$TAG"); agent_tags=(-t "$HUB_AGENT:$TAG")
  if [[ $IS_RC -eq 0 ]]; then app_tags+=(-t "$HUB_APP:latest"); agent_tags+=(-t "$HUB_AGENT:latest"); fi
  if [[ "$mode" == "push" ]]; then out=(--push); else out=(); fi

  step "Building $HUB_APP ($PLATFORMS)${out:+ and pushing}"
  docker buildx build --builder "$BUILDER" --platform "$PLATFORMS" "${app_tags[@]}" "${out[@]}" -f "$ctx/Dockerfile" "$ctx"

  step "Building $HUB_AGENT ($PLATFORMS)${out:+ and pushing}"
  docker buildx build --builder "$BUILDER" --platform "$PLATFORMS" "${agent_tags[@]}" "${out[@]}" -f "$ctx/agent/Dockerfile" "$ctx/agent"
}

if [[ $DRY_RUN -eq 1 ]]; then
  build_images check HEAD
  echo
  echo "✅ Dry run passed. A real run would release $TAG:"
  echo "   images: $HUB_APP:$TAG, $HUB_AGENT:$TAG$([[ $IS_RC -eq 0 ]] && echo ' (+ :latest)')"
  echo "   git:    bump commit on develop, merge into main, tag $TAG, push all three"
  echo "   github: release $TAG$([[ $IS_RC -eq 1 ]] && echo ' (pre-release)')"
  exit 0
fi

START_DEVELOP="$(git rev-parse develop)"
START_MAIN="$(git rev-parse --verify --quiet refs/heads/main || true)"
undo_hint() {
  echo
  echo "Nothing was pushed to origin. To undo the local changes:"
  if [[ -n "$START_MAIN" ]]; then
    echo "  git tag -d $TAG 2>/dev/null; git checkout -f main && git reset --hard $START_MAIN"
  else
    echo "  git tag -d $TAG 2>/dev/null; git checkout -f develop && git branch -D main"
  fi
  echo "  git checkout -f develop && git reset --hard $START_DEVELOP"
}
# Report once, from the main shell (set -E makes subshells inherit the trap too).
trap '[[ $BASH_SUBSHELL -eq 0 ]] && { echo "❌ Release failed."; undo_hint; }' ERR

# ── 3. Version bump on develop ───────────────────────────────────────────────
step "Bumping version to $VERSION"
sed -i -E "s|<Version>[^<]+</Version>|<Version>$VERSION</Version>|" backend/HomeLabInfo.Api.csproj agent/HomeLabInfo.Agent.csproj
# npm only accepts 3-part semver (npm version rejects 1.0.0.21), so set the field directly.
RELEASE_VERSION="$VERSION" node -e '
  const fs = require("fs"), v = process.env.RELEASE_VERSION;
  for (const f of ["frontend/package.json", "frontend/package-lock.json"]) {
    const j = JSON.parse(fs.readFileSync(f, "utf8"));
    j.version = v;
    if (j.packages && j.packages[""]) j.packages[""].version = v;
    fs.writeFileSync(f, JSON.stringify(j, null, 2) + "\n");
  }'
for f in backend/HomeLabInfo.Api.csproj agent/HomeLabInfo.Agent.csproj; do
  grep -q "<Version>$VERSION</Version>" "$f" || { echo "version bump failed in $f"; false; }
done
sed -i -E "s|^\*Manual Version: [^*]+\*|*Manual Version: $VERSION*|" USER_MANUAL.md
git add backend/HomeLabInfo.Api.csproj agent/HomeLabInfo.Agent.csproj frontend/package.json frontend/package-lock.json USER_MANUAL.md
git commit --quiet -m "chore: bump version to $VERSION"

# ── 4. Merge into main and tag ───────────────────────────────────────────────
step "Merging develop into main and tagging $TAG"
# Local main is never ahead of origin/main (checked above), so starting from origin/main loses nothing.
git checkout --quiet -B main origin/main
git merge --quiet --no-ff develop -m "Merge branch 'develop'"
git tag -a "$TAG" -m "Release $TAG"
# Bring develop up to the release merge (as done by hand before), so main never has
# commits develop lacks and the next release starts from the same point.
git checkout --quiet develop
git merge --quiet --ff-only main

# ── 5. Images, built from the tagged commit ──────────────────────────────────
build_images push "$TAG"

# ── 6. Push git ──────────────────────────────────────────────────────────────
trap - ERR
step "Pushing develop, main and $TAG to origin"
git push --quiet origin develop main "$TAG"

# ── 7. GitHub release ────────────────────────────────────────────────────────
step "Creating GitHub release $TAG"
gh_args=(--title "$TAG" --notes-file "$NOTES_BODY" --verify-tag)
if [[ $IS_RC -eq 1 ]]; then gh_args+=(--prerelease); else gh_args+=(--latest); fi
gh release create "$TAG" "${gh_args[@]}"

echo
echo "✅ Released $TAG"
