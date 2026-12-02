export const ALLOWED_COMMANDS = {
  HOSTNAME: 'hostname',
  OS_RELEASE: 'cat /etc/os-release',
  KERNEL: 'uname -r',
  CPU: 'LC_ALL=C lscpu',
  MEMORY: 'LC_ALL=C free -b',
  LOADAVG: 'cat /proc/loadavg',
  DISK: 'LC_ALL=C df -P -B1',
  UPTIME: 'cat /proc/uptime',
  REBOOT_REQUIRED: 'test -f /var/run/reboot-required',
  APT_UPGRADABLE: 'LC_ALL=C apt list --upgradable 2>/dev/null',
  APT_REFRESH: 'sudo -n /usr/local/sbin/lsm-apt-refresh',
  APT_UPGRADE: 'sudo -n /usr/local/sbin/lsm-apt-upgrade --confirmed',
  REBOOT: 'sudo -n /usr/local/sbin/lsm-reboot --confirmed',
} as const;

export type SshCommandKey = keyof typeof ALLOWED_COMMANDS;

export function getCommand(commandKey: SshCommandKey): string {
  const command = ALLOWED_COMMANDS[commandKey];

  if (!command) {
    throw new Error(`Comando SSH não autorizado: ${String(commandKey)}`);
  }

  return command;
}
