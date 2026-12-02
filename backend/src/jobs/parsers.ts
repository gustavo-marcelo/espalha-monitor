export interface ParsedMetrics {
  cpuLoad1?: number;
  cpuLoad5?: number;
  cpuLoad15?: number;
  memoryTotal?: bigint;
  memoryFree?: bigint;
  memoryAvailable?: bigint;
  uptimeSeconds?: number;
}

export interface ParsedDiskRow {
  filesystem: string;
  size?: bigint;
  used?: bigint;
  available?: bigint;
  usePercent?: number;
  mountpoint: string;
}

export function parseMetrics(loadAvg: string, memory: string, uptime: string): ParsedMetrics {
  const metrics: ParsedMetrics = {};

  const loadMatch = loadAvg.match(/([\d.]+)\s+([\d.]+)\s+([\d.]+)/);
  if (loadMatch) {
    metrics.cpuLoad1 = parseFloat(loadMatch[1]);
    metrics.cpuLoad5 = parseFloat(loadMatch[2]);
    metrics.cpuLoad15 = parseFloat(loadMatch[3]);
  }

  const memTotalLine = memory.split('\n').find((line) => line.startsWith('Mem:'));
  if (memTotalLine) {
    const parts = memTotalLine.split(/\s+/).slice(1);
    metrics.memoryTotal = BigInt(parts[0] ?? '0');
    metrics.memoryFree = BigInt(parts[2] ?? parts[1] ?? '0');
    metrics.memoryAvailable = BigInt(parts[5] ?? parts[2] ?? '0');
  }

  const uptimeMatch = uptime.match(/([\d.]+)/);
  if (uptimeMatch) {
    metrics.uptimeSeconds = parseFloat(uptimeMatch[1]);
  }

  return metrics;
}

export function parseDisk(dfOutput: string): ParsedDiskRow[] {
  const rows: ParsedDiskRow[] = [];
  const lines = dfOutput.trim().split('\n').slice(1);

  for (const line of lines) {
    const parts = line.split(/\s+/);
    if (parts.length < 6) {
      continue;
    }

    const [filesystem, size, used, available, usePercent, ...mountRest] = parts;
    rows.push({
      filesystem,
      size: size ? BigInt(size) : undefined,
      used: used ? BigInt(used) : undefined,
      available: available ? BigInt(available) : undefined,
      usePercent: usePercent ? parseFloat(usePercent.replace('%', '')) : undefined,
      mountpoint: mountRest.join(' ') || '/',
    });
  }

  return rows;
}
