import {
  Body,
  Controller,
  Post,
  Get,
  Put,
  Delete,
  Param,
  ParseUUIDPipe,
  Req,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
  StreamableFile,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
  ApiUnauthorizedResponse,
  ApiProduces,
} from '@nestjs/swagger';
import { ActivitiesService } from './activities.service';
import {
  CreateActivityDTO,
  UpdateActivityDTO,
} from './dto/create-activity.dto';
import {
  GuestActivityQueryDTO,
  GuestResultsDTO,
  GuestSubmitActivityDTO,
  SubmitActivityDTO,
  CorrectSubmissionDTO,
} from './dto/submit-activity.dto';
import { PaginationQueryDTO } from '../common/dto/pagination-query.dto';
import { Roles } from '../auth/roles.decorator';
import { ActivityOwnerGuard } from '../auth/guards/activity-owner.guard';
import { Public } from '../auth/public.decorator';

@ApiTags('Activities')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Token ausente ou inválido' })
@Controller('activities')
export class ActivitiesController {
  constructor(private readonly service: ActivitiesService) {}

  @Post()
  @Roles('PROFESSOR')
  @ApiOperation({
    summary: 'Criar nova atividade (professor)',
    description:
      'Para anexar imagens/áudios, envie os arquivos antes em POST /media/upload e use as URLs retornadas em `media[]` (nível da atividade) ou em `questions[].imageUrl` / `questions[].audioUrl`.',
  })
  @ApiResponse({ status: 201, description: 'Atividade criada com sucesso' })
  @ApiResponse({ status: 400, description: 'Dados inválidos' })
  @ApiResponse({ status: 403, description: 'Apenas professores' })
  create(@Body() dto: CreateActivityDTO, @Req() req: any) {
    return this.service.create(dto, req.user.sub);
  }

  @Get()
  @ApiOperation({
    summary: 'Listar atividades',
    description:
      'Professor: suas atividades. Aluno: atividades publicadas do seu nível ainda não respondidas (sem gabarito).',
  })
  @ApiResponse({ status: 200, description: 'Lista de atividades' })
  findAll(@Req() req: any, @Query() query: PaginationQueryDTO) {
    return this.service.findAll(req.user.sub, req.user.role, query.skip, query.take);
  }

  @Public()
  @Get('guest')
  @ApiOperation({
    summary: 'Listar atividades públicas para alunos sem conta',
    description:
      'Informe nome, etapa e ano escolar para listar atividades compatíveis ainda não respondidas.',
  })
  findGuestActivities(@Query() query: GuestActivityQueryDTO) {
    return this.service.findGuestActivities(
      query.name,
      query.gradeGroup,
      query.grade,
    );
  }

  @Public()
  @Post('results/guest')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Obter resultados de visitante pelos comprovantes de entrega' })
  guestResults(@Body() dto: GuestResultsDTO) {
    return this.service.getGuestResults(dto);
  }

  @Get('results/student')
  @Roles('ALUNO')
  @ApiOperation({ summary: 'Obter resultados do aluno' })
  @ApiResponse({ status: 200, description: 'Resultados do aluno' })
  studentResults(@Req() req: any, @Query() query: PaginationQueryDTO) {
    return this.service.getStudentResults(req.user.sub, query.skip, query.take);
  }

  @Get('results/professor')
  @Roles('PROFESSOR')
  @ApiOperation({ summary: 'Obter resultados das atividades do professor' })
  @ApiResponse({ status: 200, description: 'Resultados dos alunos' })
  professorResults(@Req() req: any, @Query() query: PaginationQueryDTO) {
    return this.service.getProfessorResults(req.user.sub, query.skip, query.take);
  }

  @Get('results/professor/export')
  @Roles('PROFESSOR')
  @ApiOperation({ summary: 'Exportar entregas e gabarito das atividades do professor em CSV' })
  @ApiProduces('text/csv')
  @ApiResponse({ status: 200, description: 'Arquivo CSV em UTF-8', schema: { type: 'string', format: 'binary' } })
  async exportProfessorResults(@Req() req: any) {
    const csv = await this.service.exportProfessorResults(req.user.sub);
    return new StreamableFile(Buffer.from(csv, 'utf8'), {
      type: 'text/csv; charset=utf-8',
      disposition: 'attachment; filename="greenboard-respostas.csv"',
    });
  }

  @Get(':id')
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOperation({ summary: 'Obter atividade específica' })
  @ApiResponse({ status: 200, description: 'Atividade encontrada' })
  @ApiResponse({ status: 404, description: 'Atividade não encontrada' })
  getOne(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    return this.service.findOneForUser(id, req.user.sub, req.user.role);
  }

  @Public()
  @Get('guest/:id')
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOperation({ summary: 'Obter atividade publicada compatível sem login' })
  getOneForGuest(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: GuestActivityQueryDTO,
  ) {
    return this.service.findOneForGuest(id, query.name, query.gradeGroup, query.grade);
  }

  @Put(':id')
  @Roles('PROFESSOR')
  @UseGuards(ActivityOwnerGuard)
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOperation({ summary: 'Atualizar atividade (inclui mídias e questões)' })
  @ApiResponse({ status: 200, description: 'Atividade atualizada' })
  @ApiResponse({ status: 403, description: 'Não autorizado' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateActivityDTO,
    @Req() req: any,
  ) {
    return this.service.update(id, req.user.sub, dto);
  }

  @Delete(':id')
  @Roles('PROFESSOR')
  @UseGuards(ActivityOwnerGuard)
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOperation({ summary: 'Deletar atividade' })
  @ApiResponse({ status: 200, description: 'Atividade deletada' })
  @ApiResponse({ status: 403, description: 'Não autorizado' })
  delete(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    return this.service.delete(id, req.user.sub);
  }

  @Post(':id/publish')
  @Roles('PROFESSOR')
  @UseGuards(ActivityOwnerGuard)
  @HttpCode(HttpStatus.OK)
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOperation({ summary: 'Publicar atividade' })
  @ApiResponse({ status: 200, description: 'Atividade publicada' })
  publish(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    return this.service.publishActivity(id, req.user.sub);
  }

  @Post(':id/submit')
  @Roles('ALUNO')
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOperation({ summary: 'Submeter respostas para atividade (aluno)' })
  @ApiResponse({ status: 201, description: 'Respostas submetidas' })
  @ApiResponse({ status: 400, description: 'Atividade já respondida' })
  submit(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SubmitActivityDTO,
    @Req() req: any,
  ) {
    return this.service.submit(id, req.user.sub, dto);
  }

  @Public()
  @Post(':id/guest-submit')
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOperation({ summary: 'Submeter atividade sem login usando nome, etapa e ano escolar' })
  @ApiResponse({ status: 201, description: 'Respostas submetidas' })
  @ApiResponse({
    status: 400,
    description: 'Identificação inválida ou atividade já respondida',
  })
  submitGuest(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: GuestSubmitActivityDTO,
  ) {
    return this.service.submitGuest(id, dto);
  }

  @Post('submission/:id/guest-receipt')
  @Roles('PROFESSOR')
  @ApiOperation({ summary: 'Gerar um código de consulta para uma entrega de visitante' })
  issueGuestReceipt(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    return this.service.issueGuestReceipt(id, req.user.sub);
  }

  @Post('submission/:id/correct')
  @Roles('PROFESSOR')
  @HttpCode(HttpStatus.OK)
  @ApiParam({ name: 'id', format: 'uuid', description: 'ID da submissão' })
  @ApiOperation({ summary: 'Corrigir submissão' })
  @ApiResponse({ status: 200, description: 'Submissão corrigida' })
  @ApiResponse({ status: 403, description: 'Não autorizado' })
  correct(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: CorrectSubmissionDTO,
    @Req() req: any,
  ) {
    return this.service.correctSubmission(id, req.user.sub, body);
  }
}
