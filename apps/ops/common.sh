# Shared by the ops commands. Checks the settings and prepares a verified database connection.
set -euo pipefail

need() {
  for name in "$@"; do
    if [ -z "${!name:-}" ]; then echo "Missing environment variable: $name" >&2; exit 1; fi
  done
}

connect() {
  need DATABASE_OWNER_URL
  if [ -n "${DATABASE_CA_CERT:-}" ]; then
    PGSSLROOTCERT="$(mktemp)"
    printf '%b\n' "$DATABASE_CA_CERT" > "$PGSSLROOTCERT"
    export PGSSLROOTCERT PGSSLMODE=verify-full
  elif [ "${APP_ENV:-}" != local ]; then
    need DATABASE_CA_CERT
  fi
}

s3_login() {
  need BACKUP_BUCKET BACKUP_AWS_KEY_ID BACKUP_AWS_SECRET BACKUP_AWS_REGION
  export AWS_ACCESS_KEY_ID="$BACKUP_AWS_KEY_ID" AWS_SECRET_ACCESS_KEY="$BACKUP_AWS_SECRET" AWS_DEFAULT_REGION="$BACKUP_AWS_REGION"
}
