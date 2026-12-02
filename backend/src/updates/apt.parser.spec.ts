import { parseAptList } from './apt.parser';

describe('parseAptList', () => {
  it('interpreta saída do Ubuntu 24.04 com atualização de segurança', () => {
    const packages = parseAptList(
      [
        'Listing...',
        'base-files/noble-updates 13ubuntu10.1 amd64 [upgradable from: 13ubuntu10]',
        'libssl3/noble-updates,noble-security 3.0.13-0ubuntu3.5 amd64 [upgradable from: 3.0.13-0ubuntu3.4]',
        'linux-image-generic/noble-security 6.8.0-45.45 amd64 [upgradable from: 6.8.0-44.44]',
      ].join('\n'),
    );

    expect(packages).toHaveLength(3);
    expect(packages[0]).toEqual({
      packageName: 'base-files',
      currentVersion: '13ubuntu10',
      candidateVersion: '13ubuntu10.1',
      origin: 'noble-updates',
      isSecurity: false,
    });
    expect(packages[1]).toMatchObject({
      packageName: 'libssl3',
      origin: 'noble-updates,noble-security',
      isSecurity: true,
    });
    expect(packages[2]).toMatchObject({
      packageName: 'linux-image-generic',
      isSecurity: true,
    });
  });

  it('interpreta saída do Ubuntu 22.04 com pacote multiarch', () => {
    const packages = parseAptList(
      [
        'Listing...',
        'libc6:amd64/jammy-updates,jammy-security 2.35-0ubuntu3.8 amd64 [upgradable from: 2.35-0ubuntu3.7]',
        'openssl/jammy-security 3.0.2-0ubuntu1.18 amd64 [upgradable from: 3.0.2-0ubuntu1.17]',
      ].join('\n'),
    );

    expect(packages).toHaveLength(2);
    expect(packages[0]).toMatchObject({
      packageName: 'libc6:amd64',
      currentVersion: '2.35-0ubuntu3.7',
      candidateVersion: '2.35-0ubuntu3.8',
      isSecurity: true,
    });
  });

  it('retorna lista vazia quando não há atualizações', () => {
    expect(parseAptList('Listing...\n')).toEqual([]);
    expect(parseAptList('')).toEqual([]);
  });

  it('ignora linhas malformadas e avisos', () => {
    const packages = parseAptList(
      [
        'WARNING: apt does not have a stable CLI interface.',
        'linha sem formato esperado',
        'curl/noble-updates 8.5.0-2ubuntu10.3 amd64 [upgradable from: 8.5.0-2ubuntu10.2]',
      ].join('\n'),
    );

    expect(packages).toHaveLength(1);
    expect(packages[0]?.packageName).toBe('curl');
  });

  it('não classifica repositório -updates como segurança', () => {
    const packages = parseAptList(
      'curl/noble-updates 8.5.0-2ubuntu10.3 amd64 [upgradable from: 8.5.0-2ubuntu10.2]',
    );

    expect(packages[0]?.isSecurity).toBe(false);
  });

  it('remove duplicatas idênticas', () => {
    const line = 'curl/noble-updates 8.5.0 amd64 [upgradable from: 8.4.0]';
    expect(parseAptList(`${line}\n${line}`)).toHaveLength(1);
  });
});
