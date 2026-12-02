export interface ParsedAptPackage {
  packageName: string;
  currentVersion: string | null;
  candidateVersion: string | null;
  origin: string;
  isSecurity: boolean;
}

const APT_LINE = /^([^/\s]+)\/(\S+)\s+(\S+)\s+(\S+)(?:\s+\[upgradable from:\s+([^\]]+)\])?/;

/**
 * Interpreta a saída de `LC_ALL=C apt list --upgradable`.
 *
 * Formato típico:
 *   libssl3/noble-updates,noble-security 3.0.13-0ubuntu3.5 amd64 [upgradable from: 3.0.13-0ubuntu3.4]
 */
export function parseAptList(output: string): ParsedAptPackage[] {
  const packages = new Map<string, ParsedAptPackage>();

  for (const rawLine of output.split('\n')) {
    const line = rawLine.trim();

    if (!line || line.startsWith('Listing...') || line.startsWith('WARNING')) {
      continue;
    }

    const match = line.match(APT_LINE);

    if (!match) {
      continue;
    }

    const [, packageName, repositories, candidateVersion, , currentVersion] = match;
    const origins = repositories
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean);

    const parsed: ParsedAptPackage = {
      packageName,
      currentVersion: currentVersion?.trim() ?? null,
      candidateVersion: candidateVersion ?? null,
      origin: origins.join(','),
      isSecurity: origins.some((origin) => /-security$/.test(origin)),
    };

    // Evita duplicatas idênticas; versões/candidatos diferentes são mantidos.
    packages.set(`${parsed.packageName}:${parsed.candidateVersion}:${parsed.origin}`, parsed);
  }

  return [...packages.values()];
}
