#!/bin/sh
set -eu

# The production image keeps only the deployed runtime closure, so it launches the built CLI directly.
HOST_IP="${DSH_BIND_HOST:-}"
if [ -z "$HOST_IP" ]; then
  HOST_IP="$(hostname -i 2>/dev/null | cut -d ' ' -f 1)"
fi
if [ -z "$HOST_IP" ]; then
  echo "dsh-web-prod: failed to resolve a concrete bind address; set DSH_BIND_HOST." >&2
  exit 1
fi

if [ -n "${DSH_TLS_CERT:-}" ] || [ -n "${DSH_TLS_KEY:-}" ]; then
  if [ -z "${DSH_TLS_CERT:-}" ] || [ -z "${DSH_TLS_KEY:-}" ]; then
    echo "dsh-web-prod: DSH_TLS_CERT and DSH_TLS_KEY must be set together." >&2
    exit 1
  fi
fi

# Env-driven custom LLM route: when any LLM_* variable is set, all three are
# required and the baked-in overlay replaces the profile's provider config.
# Launcher flags must precede the inner app arguments, so the patch flag rides
# with `--profile web` ahead of `--host`/`--port`.
LLM_PATCH=""
if [ -n "${LLM_API_KEY:-}" ] || [ -n "${LLM_BASE_URL:-}" ] || [ -n "${LLM_MODEL:-}" ]; then
  : "${LLM_API_KEY:?dsh-web-prod: LLM_API_KEY is required when LLM_* model variables are used}"
  : "${LLM_BASE_URL:?dsh-web-prod: LLM_BASE_URL is required when LLM_* model variables are used}"
  : "${LLM_MODEL:?dsh-web-prod: LLM_MODEL is required when LLM_* model variables are used}"
  LLM_PATCH="--patch /opt/dsh/llm-env.overlay.yml"
fi

set -- --profile web ${LLM_PATCH:-} --host "$HOST_IP" --port "${DSH_PORT:-3080}"

if [ -n "${DSH_PUBLIC_URL:-}" ]; then
  set -- "$@" --public-url "$DSH_PUBLIC_URL"
fi

TRUSTED_HOSTS="${DSH_TRUSTED_HOSTS:-localhost,127.0.0.1}"
OLD_IFS="$IFS"
IFS=','
for host in $TRUSTED_HOSTS; do
  if [ -n "$host" ]; then
    set -- "$@" --trusted-host "$host"
  fi
done
IFS="$OLD_IFS"

if [ -n "${DSH_TLS_CERT:-}" ]; then
  set -- "$@" --tls-cert "$DSH_TLS_CERT" --tls-key "$DSH_TLS_KEY"
fi

if [ "${DSH_NO_OPEN:-1}" = "1" ]; then
  set -- "$@" --no-open
fi

# `DSH_EXTRA_ARGS` is intentionally shell-split so callers can pass through uncommon flags.
if [ -n "${DSH_EXTRA_ARGS:-}" ]; then
  set -- "$@" ${DSH_EXTRA_ARGS}
fi

exec node /opt/dsh/node_modules/@deepseek-ai/dsh/lib/bin.js "$@"
