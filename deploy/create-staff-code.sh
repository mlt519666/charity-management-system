#!/usr/bin/env bash
set -euo pipefail

role=${1:-}
case "$role" in
  SYSTEM_ADMIN|REVIEWER|FINANCE|AUDITOR) ;;
  *) printf 'Usage: bash deploy/create-staff-code.sh SYSTEM_ADMIN|REVIEWER|FINANCE|AUDITOR [docker compose options]\n' >&2; exit 2 ;;
esac
shift
code=$(openssl rand -hex 24)
printf "INSERT INTO local_staff_enrollment(code_hash,role_code,expires_at) VALUES(UNHEX(SHA2('%s',256)),'%s',NOW(6)+INTERVAL 1 DAY);\n" \
  "$code" "$role" |
  docker compose "$@" exec -T mysql sh -c 'MYSQL_PWD="$MYSQL_PASSWORD" mysql -u "$MYSQL_USER" "$MYSQL_DATABASE"'
printf '一次性工号登记码（24 小时有效）\n%s\n' "$code"
