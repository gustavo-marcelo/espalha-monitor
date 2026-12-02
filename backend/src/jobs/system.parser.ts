export interface ParsedOsRelease {
  distribution: string | null;
  distributionVersion: string | null;
}

function unquote(value: string): string {
  return value.replace(/^["']|["']$/g, '').trim();
}

/**
 * Interpreta /etc/os-release. Prioriza ID e VERSION_ID, conforme a especificação.
 */
export function parseOsRelease(output: string): ParsedOsRelease {
  const values = new Map<string, string>();

  for (const line of output.split('\n')) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);

    if (!match) {
      continue;
    }

    values.set(match[1], unquote(match[2]));
  }

  return {
    distribution: values.get('ID') ?? values.get('NAME') ?? null,
    distributionVersion: values.get('VERSION_ID') ?? null,
  };
}

/**
 * Extrai a quantidade de CPUs de `LC_ALL=C lscpu`.
 */
export function parseCpuCores(output: string): number | null {
  const match = output.match(/^CPU\(s\):\s+(\d+)/m);

  if (!match) {
    return null;
  }

  const cores = Number(match[1]);

  return Number.isInteger(cores) && cores > 0 ? cores : null;
}
