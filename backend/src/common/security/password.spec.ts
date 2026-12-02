import { hashPassword, verifyPassword } from './password';

describe('password', () => {
  it('gera hash diferente por salt e valida a senha correta', async () => {
    const first = await hashPassword('senha-super-secreta');
    const second = await hashPassword('senha-super-secreta');

    expect(first).not.toEqual(second);
    await expect(verifyPassword('senha-super-secreta', first)).resolves.toBe(true);
    await expect(verifyPassword('senha-super-secreta', second)).resolves.toBe(true);
  });

  it('rejeita senha incorreta e hash malformado', async () => {
    const hash = await hashPassword('correta');

    await expect(verifyPassword('incorreta', hash)).resolves.toBe(false);
    await expect(verifyPassword('correta', 'invalido')).resolves.toBe(false);
    await expect(verifyPassword('correta', 'scrypt$abc$def')).resolves.toBe(false);
  });
});
