import {
  BadRequestException, Controller, Delete, ForbiddenException, Headers, NotFoundException,
} from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiResponse, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { createHash, timingSafeEqual } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { Public } from '../auth/public.decorator';
import { PrismaService } from '../prisma/prisma.service';

@ApiTags('Manutenção')
@ApiSecurity('maintenanceKey')
@ApiResponse({ status: 400, description: 'Confirmação da operação ausente ou incorreta' })
@ApiResponse({ status: 403, description: 'Chave de manutenção inválida' })
@ApiResponse({ status: 404, description: 'Manutenção desabilitada' })
@ApiResponse({
  status: 200,
  description: 'Totais excluídos pela operação',
  schema: {
    type: 'object',
    properties: { activities: { type: 'integer' }, submissions: { type: 'integer' }, accounts: { type: 'integer' } },
  },
})
@Public()
@Throttle({ default: { limit: 5, ttl: 60000 } })
@Controller('maintenance')
export class MaintenanceController {
  constructor(private readonly prisma: PrismaService) {}

  @Delete('activities')
  @ApiOperation({ summary: 'Apagar todas as atividades e suas entregas' })
  @ApiHeader({ name: 'X-Confirm-Reset', required: true, schema: { enum: ['DELETE_ACTIVITIES'] } })
  clearActivities(
    @Headers('x-maintenance-key') key?: string,
    @Headers('x-confirm-reset') confirmation?: string,
  ) {
    this.authorize(key, confirmation, 'DELETE_ACTIVITIES');
    return this.reset(false);
  }

  @Delete('accounts')
  @ApiOperation({ summary: 'Apagar todas as contas e os dados educacionais vinculados' })
  @ApiHeader({ name: 'X-Confirm-Reset', required: true, schema: { enum: ['DELETE_ACCOUNTS'] } })
  clearAccounts(
    @Headers('x-maintenance-key') key?: string,
    @Headers('x-confirm-reset') confirmation?: string,
  ) {
    this.authorize(key, confirmation, 'DELETE_ACCOUNTS');
    return this.reset(true);
  }

  private authorize(key: string | undefined, confirmation: string | undefined, expected: string) {
    const configured = process.env.MAINTENANCE_KEY?.trim();
    if (!configured || configured.length < 32) throw new NotFoundException('Manutenção desabilitada');

    const digest = (value: string) => createHash('sha256').update(value).digest();
    if (!key || !timingSafeEqual(digest(key), digest(configured))) {
      throw new ForbiddenException('Chave de manutenção inválida');
    }
    if (confirmation !== expected) {
      throw new BadRequestException('Informe a confirmação exata da operação de limpeza');
    }
  }

  private reset(accounts: boolean) {
    return this.prisma.$transaction(async (tx) => {
      const submissions = await tx.submission.deleteMany();
      const activities = await tx.activity.deleteMany();
      const users = accounts ? await tx.user.deleteMany() : { count: 0 };
      return { activities: activities.count, submissions: submissions.count, accounts: users.count };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }
}
