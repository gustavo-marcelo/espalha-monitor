import { parseCpuCores, parseOsRelease } from './system.parser';

describe('parseOsRelease', () => {
  it('interpreta Ubuntu 24.04', () => {
    const result = parseOsRelease(
      [
        'PRETTY_NAME="Ubuntu 24.04.1 LTS"',
        'NAME="Ubuntu"',
        'VERSION_ID="24.04"',
        'VERSION="24.04.1 LTS (Noble Numbat)"',
        'ID=ubuntu',
        'ID_LIKE=debian',
      ].join('\n'),
    );

    expect(result).toEqual({ distribution: 'ubuntu', distributionVersion: '24.04' });
  });

  it('interpreta Debian 12', () => {
    const result = parseOsRelease(
      [
        'PRETTY_NAME="Debian GNU/Linux 12 (bookworm)"',
        'NAME="Debian GNU/Linux"',
        'VERSION_ID="12"',
        'ID=debian',
      ].join('\n'),
    );

    expect(result).toEqual({ distribution: 'debian', distributionVersion: '12' });
  });

  it('retorna nulos sem os campos esperados', () => {
    expect(parseOsRelease('QUALQUER=coisa\n')).toEqual({
      distribution: null,
      distributionVersion: null,
    });
  });
});

describe('parseCpuCores', () => {
  it('extrai CPU(s) do lscpu', () => {
    expect(parseCpuCores('Architecture: x86_64\nCPU(s): 8\nThread(s) per core: 2\n')).toBe(8);
  });

  it('retorna null sem a linha de CPU(s)', () => {
    expect(parseCpuCores('Architecture: x86_64\n')).toBeNull();
  });
});
