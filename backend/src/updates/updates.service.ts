import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { UpdatesQueryDto } from './dto/updates-query.dto';

const INVENTORY_SELECT = {
  id: true,
  serverId: true,
  jobId: true,
  collectedAt: true,
  packageCount: true,
  securityCount: true,
  rebootRequired: true,
} satisfies Prisma.AptInventorySelect;

const PACKAGE_SELECT = {
  id: true,
  packageName: true,
  currentVersion: true,
  candidateVersion: true,
  origin: true,
  isSecurity: true,
} satisfies Prisma.AptUpdateSelect;

@Injectable()
export class UpdatesService {
  constructor(private readonly prisma: PrismaService) {}

  async latestForServer(serverId: string, query: UpdatesQueryDto) {
    const inventory = await this.prisma.aptInventory.findFirst({
      where: { serverId },
      orderBy: { collectedAt: 'desc' },
      select: INVENTORY_SELECT,
    });

    if (!inventory) {
      return {
        inventory: null,
        items: [],
        page: query.page,
        pageSize: query.pageSize,
        total: 0,
        securityTotal: 0,
      };
    }

    const where: Prisma.AptUpdateWhereInput = {
      inventoryId: inventory.id,
      ...(query.securityOnly ? { isSecurity: true } : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.aptUpdate.findMany({
        where,
        orderBy: [{ isSecurity: 'desc' }, { packageName: 'asc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        select: PACKAGE_SELECT,
      }),
      this.prisma.aptUpdate.count({ where }),
    ]);

    return {
      inventory,
      items,
      page: query.page,
      pageSize: query.pageSize,
      total,
      securityTotal: inventory.securityCount,
    };
  }

  async listLatest(securityOnly = false) {
    const inventories = await this.prisma.aptInventory.findMany({
      distinct: ['serverId'],
      orderBy: [{ serverId: 'asc' }, { collectedAt: 'desc' }],
      select: {
        ...INVENTORY_SELECT,
        server: {
          select: {
            id: true,
            name: true,
            address: true,
            sshPort: true,
            status: true,
            enabled: true,
          },
        },
      },
    });

    const items = inventories
      .filter((inventory) => inventory.server.enabled)
      .filter((inventory) => !securityOnly || inventory.securityCount > 0)
      .map((inventory) => ({
        server: inventory.server,
        inventory: {
          id: inventory.id,
          jobId: inventory.jobId,
          collectedAt: inventory.collectedAt,
          packageCount: inventory.packageCount,
          securityCount: inventory.securityCount,
          rebootRequired: inventory.rebootRequired,
        },
      }));

    return {
      items,
      generatedAt: new Date().toISOString(),
    };
  }

  async summary() {
    const inventories = await this.prisma.aptInventory.findMany({
      distinct: ['serverId'],
      orderBy: [{ serverId: 'asc' }, { collectedAt: 'desc' }],
      select: {
        packageCount: true,
        securityCount: true,
        rebootRequired: true,
      },
    });

    return {
      serversWithUpdates: inventories.filter((inventory) => inventory.packageCount > 0).length,
      totalPackages: inventories.reduce((total, inventory) => total + inventory.packageCount, 0),
      securityUpdates: inventories.reduce((total, inventory) => total + inventory.securityCount, 0),
      rebootRequired: inventories.filter((inventory) => inventory.rebootRequired).length,
    };
  }
}
