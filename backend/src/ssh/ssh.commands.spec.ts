import { ALLOWED_COMMANDS, getCommand, SshCommandKey } from './ssh.commands';

describe('whitelist de comandos SSH', () => {
  it('retorna o comando exato cadastrado', () => {
    expect(getCommand('HOSTNAME')).toBe(ALLOWED_COMMANDS.HOSTNAME);
    expect(getCommand('KERNEL')).toBe('uname -r');
  });

  it('bloqueia comando fora da whitelist', () => {
    expect(() => getCommand('rm -rf /' as SshCommandKey)).toThrow(
      'Comando SSH não autorizado: rm -rf /',
    );
  });

  it('não permite injeção por meio de chave inexistente', () => {
    expect(() => getCommand('HOSTNAME; whoami' as SshCommandKey)).toThrow(
      'Comando SSH não autorizado',
    );
  });
});
