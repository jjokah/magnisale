#!/usr/bin/env bash
# Rolls out one release on the VM, and returns to the previous one if it fails.
# Called by .github/workflows/deploy.yml:
#   sudo bash vm-deploy.sh <registry> <image-tag> <path-to-compose.yaml>
set -euo pipefail

REGISTRY=$1
TAG=$2
COMPOSE_SOURCE=$3
ROOT=/opt/magnisale
SECRET=magnisale-platform-env

umask 077
cd "$ROOT"
work=$(mktemp -d "$ROOT/.deploy.XXXXXXXX")
files=(.env compose.yaml release.env)
switching=false

# Never send interpolated Compose diagnostics or container logs to Actions.
compose() {
  local dir=$1
  shift
  docker compose --project-directory "$ROOT" --env-file "$dir/.env" --env-file "$dir/release.env" \
    -f "$dir/compose.yaml" "$@" >/dev/null 2>&1
}

# Check the public endpoint as well as Docker health. An HTML fallback or a
# redirect to a login page must not count as a working API.
release_is_healthy() {
  local app_url status
  app_url=$(sed -n "s/^APP_URL=['\"]\{0,1\}\([^'\"]*\)['\"]\{0,1\}$/\1/p" .env) || return 1
  [[ "$app_url" == https://* ]] || return 1
  compose "$ROOT" up -d --no-build --wait --wait-timeout 180 --remove-orphans || return 1
  status=$(curl -fs --retry 12 --retry-delay 5 --retry-all-errors --max-time 10 \
    --output "$work/health.json" --write-out '%{http_code}' \
    "${app_url%/}/api/v1/health") || return 1
  [[ "$status" == 200 && "$(<"$work/health.json")" == '{"status":"ok"}' ]]
}

# Move files atomically on the same filesystem. Keep the private backup intact
# until the previous stack has also passed its external health check.
activate() {
  local dir=$1 file
  for file in "${files[@]}"; do
    install -m 0600 "$dir/$file" "$work/next" || return 1
    mv "$work/next" "$file" || return 1
  done
}

finish() {
  local result=$?
  trap - EXIT
  if [ "$switching" = true ]; then
    result=1
    if [ -d "$work/previous" ]; then
      # Database migrations only move forward. Restore configuration and images.
      if activate "$work/previous" && release_is_healthy; then
        echo "Restored the previous release and verified its health." >&2
      else
        echo "Rollback failed. Check the VM. Private recovery files remain in $work/previous." >&2
        exit 1
      fi
    else
      # No working version exists yet. Do not mark this attempt as a rollback target.
      if [ -f release.env ]; then mv release.env failed-release.env; fi
      echo "No previous release was available. Check the first deployment on the VM." >&2
    fi
  fi
  rm -rf -- "$work"
  exit "$result"
}
trap finish EXIT

install -m 0600 "$COMPOSE_SOURCE" "$work/compose.yaml"
if ! gcloud secrets versions access latest --secret="$SECRET" 2>/dev/null | tr -d '\r' > "$work/.env"; then
  echo "Could not read deployment settings." >&2
  exit 1
fi
printf 'IMAGE_REGISTRY=%s\nIMAGE_TAG=%s\n' "$REGISTRY" "$TAG" > "$work/release.env"
if ! gcloud auth configure-docker "${REGISTRY%%/*}" --quiet >/dev/null 2>&1; then
  echo "Could not configure registry access." >&2
  exit 1
fi

# Pull with the candidate's configuration before touching any active file.
if ! compose "$work" pull --quiet; then
  echo "Could not pull release $TAG. Active configuration is unchanged." >&2
  exit 1
fi

if [ -f release.env ]; then
  mkdir "$work/previous"
  for file in "${files[@]}"; do
    install -m 0600 "$file" "$work/previous/$file"
  done
fi

switching=true
activate "$work"
if ! release_is_healthy; then
  echo "Release $TAG failed its health check." >&2
  exit 1
fi
switching=false
# Existing accounts may predate encrypted Google token storage. Do this once,
# after confirming the compatible release is healthy. The command counts
# candidates before writing, and a retry skips already encrypted credentials.
# A failed maintenance step must not roll back to an older token reader.
if [ ! -f .google-tokens-v1 ]; then
  if compose "$ROOT" exec -T api node index.js google-tokens --apply; then
    touch .google-tokens-v1
    echo "Google token storage upgrade completed."
  else
    echo "The platform is live but the Google token upgrade needs a retry." >&2
    exit 1
  fi
fi
docker image prune -af --filter "until=168h" >/dev/null 2>&1 || echo "Image cleanup failed." >&2
echo "Release $TAG is live."
