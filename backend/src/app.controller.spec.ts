import { AppController } from './app.controller';

describe('AppController', () => {
  const prisma = {
    $queryRaw: jest.fn(),
  };

  const controller = new AppController(prisma as never);

  beforeEach(() => {
    prisma.$queryRaw.mockReset();
  });

  it('retorna o healthcheck da API', () => {
    expect(controller.health()).toEqual({
      status: 'ok',
      service: 'lsm-api',
    });
  });

  it('retorna liveness sem consultar o banco', () => {
    expect(controller.live()).toEqual({ status: 'ok' });
    expect(prisma.$queryRaw).not.toHaveBeenCalled();
  });

  it('retorna readiness com o banco disponível', async () => {
    prisma.$queryRaw.mockResolvedValue([{ '?column?': 1 }]);

    await expect(controller.ready()).resolves.toEqual({
      status: 'ok',
      database: 'up',
    });
  });

  it('falha o readiness quando o banco está indisponível', async () => {
    prisma.$queryRaw.mockRejectedValue(new Error('conexão recusada'));

    await expect(controller.ready()).rejects.toMatchObject({
      status: 503,
    });
  });
});
