#!/bin/sh
set -eu

export LC_ALL=C
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin

echo "hostname=$(hostname)"
echo "kernel=$(uname -r)"
echo "cpu_cores=$(getconf _NPROCESSORS_ONLN)"
echo "uptime_seconds=$(cut -d' ' -f1 /proc/uptime)"
echo "loadavg=$(cut -d' ' -f1-3 /proc/loadavg)"

if [ -r /etc/os-release ]; then
  # shellcheck disable=SC1091
  . /etc/os-release
  echo "distribution=${ID:-unknown}"
  echo "distribution_version=${VERSION_ID:-unknown}"
fi

echo "reboot_required=$(test -f /var/run/reboot-required && echo true || echo false)"

echo "---memory---"
free -b
echo "---disk---"
df -P -B1
