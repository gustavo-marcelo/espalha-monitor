import { fingerprintToHex, fingerprintsMatch } from './fingerprint';

describe('fingerprint', () => {
  const raw = Buffer.alloc(32, 0xab);
  const hex = raw.toString('hex');
  const base64 = raw.toString('base64');

  it('normaliza fingerprint em hexadecimal', () => {
    expect(fingerprintToHex(hex.toUpperCase())).toBe(hex);
    expect(fingerprintToHex(`SHA256:${hex.match(/.{2}/g)?.join(':')}`)).toBe(hex);
  });

  it('converte fingerprint base64 do OpenSSH para hexadecimal', () => {
    expect(fingerprintToHex(`SHA256:${base64}`)).toBe(hex);
  });

  it('compara fingerprints em formatos diferentes', () => {
    expect(fingerprintsMatch(`SHA256:${base64}`, hex)).toBe(true);
    expect(fingerprintsMatch(`SHA256:${base64}`, Buffer.alloc(32, 0xcd).toString('hex'))).toBe(
      false,
    );
  });

  it('rejeita fingerprint inválido', () => {
    expect(() => fingerprintToHex('SHA256:curto')).toThrow('Fingerprint SHA256 inválido');
  });
});
