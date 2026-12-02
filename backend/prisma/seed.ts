import { PrismaClient, UserRole } from '@prisma/client';
import { hashPassword } from '../src/common/security/password';

const prisma = new PrismaClient();

async function main(): Promise<void> {
  const email = process.env.SEED_ADMIN_EMAIL ?? 'admin@lsm.local';
  const displayName = process.env.SEED_ADMIN_NAME ?? 'Administrador LSM';
  const password = process.env.SEED_ADMIN_PASSWORD;

  if (!password || password.length < 8) {
    throw new Error(
      'Defina SEED_ADMIN_PASSWORD com pelo menos 8 caracteres antes de rodar o seed.',
    );
  }

  const existing = await prisma.appUser.findUnique({ where: { email } });

  if (existing) {
    console.log(`Usuário administrador já existe: ${email}`);
    return;
  }

  await prisma.appUser.create({
    data: {
      email,
      displayName,
      passwordHash: await hashPassword(password),
      role: UserRole.ADMIN,
      enabled: true,
    },
  });

  console.log(`Usuário administrador criado: ${email}`);
}

main()
  .catch((error: unknown) => {
    console.error('Falha ao executar o seed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
