import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { Client } from 'ssh2';
import { fingerprintToHex, fingerprintsMatch } from './fingerprint';
import { getCommand, SshCommandKey } from './ssh.commands';

const MAX_OUTPUT_BYTES = 1024 * 1024;

export type SshErrorCode =
  'CONNECTION' | 'FINGERPRINT_MISMATCH' | 'KEY_NOT_FOUND' | 'TIMEOUT' | 'COMMAND';

export class SshConnectionError extends Error {
  constructor(
    message: string,
    readonly code: SshErrorCode,
  ) {
    super(message);
    this.name = 'SshConnectionError';
  }
}

export interface SshTarget {
  address: string;
  port: number;
  username: string;
  privateKeyRef: string;
  expectedFingerprint: string;
}

export interface CommandResult {
  stdout: string;
  stderr: string;
  exitCode: number | null;
  startedAt: Date;
  finishedAt: Date;
  truncated: boolean;
}

export interface SshTestResult {
  success: true;
  hostname: string;
  fingerprint: string;
  latencyMs: number;
}

@Injectable()
export class SshService {
  constructor(private readonly configService: ConfigService) {}

  async testConnection(target: SshTarget): Promise<SshTestResult> {
    const startedAt = Date.now();
    const result = await this.execute(target, 'HOSTNAME');

    if (result.exitCode !== 0) {
      throw new SshConnectionError(
        `O comando de teste retornou código ${result.exitCode ?? 'desconhecido'}`,
        'COMMAND',
      );
    }

    return {
      success: true,
      hostname: result.stdout.trim().split('\n')[0] ?? '',
      fingerprint: fingerprintToHex(target.expectedFingerprint),
      latencyMs: Date.now() - startedAt,
    };
  }

  async execute(target: SshTarget, commandKey: SshCommandKey): Promise<CommandResult> {
    const command = getCommand(commandKey);
    const startedAt = new Date();
    const { client } = await this.connect(target);
    const commandTimeout = this.configService.get<number>('SSH_COMMAND_TIMEOUT_MS', 60_000);

    return new Promise<CommandResult>((resolve, reject) => {
      let settled = false;
      let stdout = '';
      let stderr = '';
      let truncated = false;

      const finish = (callback: () => void): void => {
        if (settled) {
          return;
        }

        settled = true;
        clearTimeout(timer);
        client.off('error', onClientError);
        client.end();
        callback();
      };

      const append = (current: string, chunk: Buffer): string => {
        const text = chunk.toString('utf8');
        const remaining = MAX_OUTPUT_BYTES - Buffer.byteLength(current, 'utf8');

        if (remaining <= 0) {
          truncated = true;
          return current;
        }

        if (Buffer.byteLength(text, 'utf8') > remaining) {
          truncated = true;
          return current + text.slice(0, remaining);
        }

        return current + text;
      };

      const onClientError = (error: Error): void => {
        finish(() => reject(new SshConnectionError(error.message, 'CONNECTION')));
      };

      const timer = setTimeout(() => {
        finish(() =>
          reject(
            new SshConnectionError(
              `Tempo limite de execução excedido (${commandTimeout} ms)`,
              'TIMEOUT',
            ),
          ),
        );
      }, commandTimeout);

      client.on('error', onClientError);

      client.exec(command, (error, stream) => {
        if (error) {
          finish(() => reject(new SshConnectionError(error.message, 'COMMAND')));
          return;
        }

        stream.on('data', (chunk: Buffer) => {
          stdout = append(stdout, chunk);
        });

        stream.stderr.on('data', (chunk: Buffer) => {
          stderr = append(stderr, chunk);
        });

        stream.on('error', (streamError: Error) => {
          finish(() => reject(new SshConnectionError(streamError.message, 'COMMAND')));
        });

        stream.on('close', (code: number | null) => {
          finish(() =>
            resolve({
              stdout,
              stderr,
              exitCode: code ?? null,
              startedAt,
              finishedAt: new Date(),
              truncated,
            }),
          );
        });
      });
    });
  }

  private async connect(target: SshTarget): Promise<{ client: Client; fingerprint: string }> {
    const privateKey = await this.loadPrivateKey(target.privateKeyRef);
    const expectedFingerprint = fingerprintToHex(target.expectedFingerprint);
    const connectTimeout = this.configService.get<number>('SSH_CONNECT_TIMEOUT_MS', 10_000);
    const client = new Client();

    return new Promise<{ client: Client; fingerprint: string }>((resolve, reject) => {
      let settled = false;
      let fingerprintError: string | undefined;

      const finish = (callback: () => void): void => {
        if (settled) {
          return;
        }

        settled = true;
        clearTimeout(timer);
        callback();
      };

      const timer = setTimeout(() => {
        finish(() => {
          client.end();
          reject(
            new SshConnectionError(
              `Tempo limite de conexão excedido (${connectTimeout} ms)`,
              'TIMEOUT',
            ),
          );
        });
      }, connectTimeout);

      client.once('ready', () => {
        finish(() => resolve({ client, fingerprint: expectedFingerprint }));
      });

      client.once('error', (error: Error) => {
        finish(() =>
          reject(
            new SshConnectionError(
              fingerprintError ?? error.message,
              fingerprintError ? 'FINGERPRINT_MISMATCH' : 'CONNECTION',
            ),
          ),
        );
      });

      client.connect({
        host: target.address,
        port: target.port,
        username: target.username,
        privateKey,
        hostHash: 'sha256',
        hostVerifier: (receivedFingerprint: string) => {
          try {
            if (fingerprintsMatch(expectedFingerprint, receivedFingerprint)) {
              return true;
            }

            fingerprintError = 'Fingerprint do servidor não confere';
            return false;
          } catch {
            fingerprintError = 'Fingerprint do servidor inválido';
            return false;
          }
        },
        readyTimeout: connectTimeout,
        keepaliveInterval: 10_000,
        keepaliveCountMax: 2,
      });
    });
  }

  private async loadPrivateKey(privateKeyRef: string): Promise<Buffer> {
    const keyDirectory = path.resolve(
      this.configService.get<string>('SSH_KEY_DIR', './secrets/ssh'),
    );
    const keyPath = path.resolve(keyDirectory, privateKeyRef);

    if (keyPath !== keyDirectory && !keyPath.startsWith(`${keyDirectory}${path.sep}`)) {
      throw new SshConnectionError('Referência de chave privada inválida', 'KEY_NOT_FOUND');
    }

    try {
      return await readFile(keyPath);
    } catch {
      throw new SshConnectionError('Chave privada não encontrada', 'KEY_NOT_FOUND');
    }
  }
}
