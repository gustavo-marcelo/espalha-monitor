import { parseDisk, parseMetrics } from './parsers';

describe('parsers de métricas', () => {
  it('interpreta load average, memória e uptime', () => {
    const metrics = parseMetrics(
      '0.52 0.41 0.38 1/523 12345\n',
      '               total        used        free      shared  buff/cache   available\nMem:     8589934592  2147483648  1073741824  268435456  5368709120  5905580032\nSwap:    2147483648           0  2147483648\n',
      '123456.78 987654.32\n',
    );

    expect(metrics.cpuLoad1).toBe(0.52);
    expect(metrics.cpuLoad5).toBe(0.41);
    expect(metrics.cpuLoad15).toBe(0.38);
    expect(metrics.memoryTotal).toBe(8589934592n);
    expect(metrics.memoryFree).toBe(1073741824n);
    expect(metrics.memoryAvailable).toBe(5905580032n);
    expect(metrics.uptimeSeconds).toBe(123456.78);
  });

  it('interpreta saída do df -P -B1', () => {
    const disks = parseDisk(
      'Filesystem     1-blocks      Used Available Capacity Mounted on\n' +
        '/dev/sda1    53687091200 21474836480 32212254720      40% /\n' +
        'tmpfs          104857600         0   104857600       0% /run/user/0\n',
    );

    expect(disks).toHaveLength(2);
    expect(disks[0]).toMatchObject({
      filesystem: '/dev/sda1',
      size: 53687091200n,
      used: 21474836480n,
      available: 32212254720n,
      usePercent: 40,
      mountpoint: '/',
    });
    expect(disks[1]?.mountpoint).toBe('/run/user/0');
  });

  it('ignora linhas malformadas do df', () => {
    expect(parseDisk('header\nlinha incompleta\n')).toEqual([]);
  });
});
