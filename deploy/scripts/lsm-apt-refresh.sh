#!/bin/sh
set -eu

export LC_ALL=C
export DEBIAN_FRONTEND=noninteractive

logger -t lsm-apt-refresh "atualizando índices APT"

exec apt-get update
