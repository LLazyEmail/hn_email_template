#!/usr/bin/env bash
# Add a patch changeset for a Renovate or Dependabot dependency PR when
# the branch does not already have one. Exit 0 when there is nothing to do.
set -euo pipefail

BASE_REF="${BASE_REF:-origin/main}"
TITLE="${TITLE:-Dependency update}"
PR_NUMBER="${PR_NUMBER:-}"
COMMIT="${COMMIT:-0}"

if ! git rev-parse --verify "$BASE_REF" >/dev/null 2>&1; then
  echo "Base ref $BASE_REF is missing; fetch it first." >&2
  exit 1
fi

# New changeset fragments on this branch (ignore the folder docs / config).
existing="$(git diff --name-only --diff-filter=A "${BASE_REF}...HEAD" -- .changeset \
  | grep -E '\.md$' \
  | grep -vE '(^|/)README\.md$' \
  || true)"
if [ -n "$existing" ]; then
  echo "PR already has a changeset:"
  printf '%s\n' "$existing"
  exit 0
fi

changed="$(git diff --name-only "${BASE_REF}...HEAD")"
if ! printf '%s\n' "$changed" | grep -qE '(^|/)package\.json$|(^|/)package-lock\.json$'; then
  echo "No package.json or package-lock.json changes; skipping."
  exit 0
fi

# Map changed sub-module package.json files to published package names.
packages="$(python3 - "$BASE_REF" << 'PY'
import json, subprocess, sys

base = sys.argv[1]
names = subprocess.check_output(
    ["git", "diff", "--name-only", f"{base}...HEAD"], text=True
).splitlines()

pkg_files = [n for n in names if n.endswith("package.json") and n.startswith("sub-modules/")]
found = []
for path in pkg_files:
    try:
        raw = subprocess.check_output(["git", "show", f"HEAD:{path}"], text=True)
    except subprocess.CalledProcessError:
        continue
    data = json.loads(raw)
    name = data.get("name")
    if name and not data.get("private"):
        found.append(name)

# Lockfile-only or root-only dependency bumps: patch every published package.
if not found:
    found = [
        "atherdon-newsletter-js-layouts-typography",
        "atherdon-newsletter-js-layouts-misc",
        "atherdon-newsletter-js-layouts-body",
    ]
print("\n".join(found))
PY
)"

if [ -z "$packages" ]; then
  echo "No published packages to bump; skipping."
  exit 0
fi

mkdir -p .changeset
if [ -n "$PR_NUMBER" ]; then
  id="renovate-pr-${PR_NUMBER}"
  summary="${TITLE} (#${PR_NUMBER})"
else
  id="renovate-$(date -u +%Y%m%d%H%M%S)"
  summary="$TITLE"
fi
file=".changeset/${id}.md"

if [ -e "$file" ]; then
  echo "$file already exists; skipping."
  exit 0
fi

{
  echo "---"
  while IFS= read -r pkg; do
    [ -n "$pkg" ] || continue
    echo "\"${pkg}\": patch"
  done <<< "$packages"
  echo "---"
  echo ""
  printf '%s\n' "$summary"
  echo ""
} > "$file"

echo "Wrote $file:"
cat "$file"

if [ "$COMMIT" != "1" ]; then
  exit 0
fi

git add "$file"
if git diff --cached --quiet; then
  echo "Nothing to commit."
  exit 0
fi

git commit -m "chore: add patch changeset for dependency update

${summary}"
echo "Committed $file"
