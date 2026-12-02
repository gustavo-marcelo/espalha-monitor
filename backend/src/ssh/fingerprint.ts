const SHA256_HEX_LENGTH = 64;

export function fingerprintToHex(fingerprint: string): string {
  const cleaned = fingerprint
    .trim()
    .replace(/^SHA256:/i, '')
    .replace(/[:\s]/g, '');

  if (new RegExp(`^[a-f0-9]{${SHA256_HEX_LENGTH}}$`, 'i').test(cleaned)) {
    return cleaned.toLowerCase();
  }

  const decoded = Buffer.from(cleaned, 'base64');

  if (decoded.length === 32) {
    return decoded.toString('hex');
  }

  throw new Error('Fingerprint SHA256 inválido');
}

export function fingerprintsMatch(expected: string, received: string): boolean {
  return fingerprintToHex(expected) === fingerprintToHex(received);
}
