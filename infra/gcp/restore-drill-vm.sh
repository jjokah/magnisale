#!/usr/bin/env bash
# Runs on the temporary VM of a restore drill, never on the platform VM.
# Called by restore-drill.ps1, in this order:
#   sudo bash restore-drill-vm.sh prepare   (online, before the restored disk is attached)
#   sudo bash restore-drill-vm.sh offline   (after the public address is removed)
#   sudo bash restore-drill-vm.sh check     (with the restored disk attached)
set -euo pipefail

# Same image as docker/compose.yaml, so the data files open as they do in production.
IMAGE=postgres:17-alpine
CONTAINER=restore-drill-db
DEVICE=/dev/disk/by-id/google-restored-part1
MOUNT=/mnt/restored
DATA=$MOUNT/var/lib/docker/volumes/magnisale_postgres-data/_data

fail() {
  echo "$1" >&2
  exit 1
}

# The deploy script creates this directory on the platform VM only.
[ ! -e /opt/magnisale ] || fail "This looks like the platform VM. Nothing was done."

can_reach_internet() {
  timeout 5 bash -c '</dev/tcp/1.1.1.1/443' 2>/dev/null
}

prepare() {
  export DEBIAN_FRONTEND=noninteractive
  # The first boot may still hold the package lock.
  apt-get -o DPkg::Lock::Timeout=300 update -q
  apt-get -o DPkg::Lock::Timeout=300 install -yq docker.io
  docker pull --quiet "$IMAGE"
  # Without this, the offline check below could pass for the wrong reason.
  can_reach_internet || fail "The internet probe does not work, so isolation could not be proven."
}

offline() {
  if can_reach_internet; then fail "The drill VM can still reach the internet."; fi
}

check() {
  local _ state
  for _ in {1..30}; do
    [ -b "$DEVICE" ] && break
    sleep 2
  done
  [ -b "$DEVICE" ] || fail "The restored disk did not appear."
  [ "$(readlink -f "$DEVICE")" != "$(readlink -f "$(findmnt -no SOURCE /)")" ] ||
    fail "The VM is running from the restored disk."

  mkdir -p "$MOUNT"
  # Writable, because Postgres has to replay its log. Nothing on the disk can be executed.
  mountpoint -q "$MOUNT" || mount -o nodev,nosuid,noexec "$DEVICE" "$MOUNT"
  [ -f "$DATA/PG_VERSION" ] || fail "The snapshot has no Postgres data at the expected path."

  # Only Postgres starts, and it has no network. The restored containers, including
  # the tunnel and the API, stay as files on the mounted disk.
  docker run -d --name "$CONTAINER" --network none --restart no --pull never \
    -v "$DATA:/var/lib/postgresql/data" "$IMAGE" >/dev/null
  for _ in {1..150}; do
    state=$(docker inspect --format '{{.State.Running}}' "$CONTAINER")
    if [ "$state" != true ] || docker exec "$CONTAINER" pg_isready -q -U magnisale; then break; fi
    sleep 2
  done
  if ! docker exec "$CONTAINER" pg_isready -q -U magnisale; then
    docker logs --tail 20 "$CONTAINER" >&2
    fail "Postgres did not start on the restored data."
  fi

  # Reads every row, so a damaged table fails here even if counting it works.
  docker exec "$CONTAINER" pg_dump -U magnisale magnisale >/dev/null || fail "Some restored data cannot be read."

  # The report restore-drill.ps1 reads. Names and counts only, no customer data.
  docker exec -i "$CONTAINER" psql -XqAt -F ' ' -v ON_ERROR_STOP=1 -U magnisale magnisale <<'SQL'
select 'migration', max(created_at) from drizzle.__drizzle_migrations;
select format('select %L, %L, count(*) from public.%I', 'table', tablename, tablename)
from pg_tables where schemaname = 'public' order by tablename
\gexec
select 'complete';
SQL
}

case "${1:-}" in
  prepare | offline | check) "$1" ;;
  *) fail "Usage: restore-drill-vm.sh prepare|offline|check" ;;
esac
