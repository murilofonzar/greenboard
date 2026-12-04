import { createHash, randomBytes } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { activityRelations as ACTIVITY_INCLUDE } from './activity-relations';
import { createResultsCsv, professorResultsInclude } from './results-csv';
import { getCorrectOptions, matchesCorrectOptions } from './question-answers';
import {
  ActivityMediaDTO,
  CreateActivityDTO,
  CreateQuestionDTO,
  MEDIA_URL_REGEX,
  UpdateActivityDTO,
} from './dto/create-activity.dto';
import {
  GuestSubmitActivityDTO,
  GuestResultsDTO,
  SubmitActivityDTO,
  CorrectSubmissionDTO,
} from './dto/submit-activity.dto';
import {
  ActivityType,
  EducationLevel,
  Grade,
  GradeGroup,
  HighSchoolGrade,
  Prisma,
  Role,
} from '@prisma/client';

type ActivityWithRelations = Prisma.ActivityGetPayload<{
  include: typeof ACTIVITY_INCLUDE;
}>;

type SubmissionIdentity =
  | { studentId: string }
  | {
      guestName: string;
      guestNameKey: string;
      guestGradeGroup: GradeGroup;
      guestGrade: Grade;
      guestResultHash: string;
    };

const cleanGuestName = (name: string) => name.normalize('NFC').trim().replace(/\s+/g, ' ');
const guestNameKey = (name: string) => cleanGuestName(name).toLowerCase();
const hashReceipt = (receipt: string) => createHash('sha256').update(receipt).digest('hex');

@Injectable()
export class ActivitiesService {
  private readonly logger = new Logger(ActivitiesService.name);

  constructor(private prisma: PrismaService) {}

  async create(dto: CreateActivityDTO, professorId: string) {
    this.logger.log(`Criando atividade: ${dto.title} para professor ${professorId}`);

    if (
      dto.educationLevel === EducationLevel.ENSINO_FUNDAMENTAL &&
      dto.gradeGroup &&
      dto.grade
    ) {
      this.assertFundamentalGradeGroup(dto.gradeGroup, dto.grade);
    }

    if (dto.type === ActivityType.MULTIPLE_CHOICE && !dto.questions?.length) {
      throw new BadRequestException(
        'Atividade de múltipla escolha requer questões',
      );
    }

    if (dto.type === ActivityType.WORD_SEARCH && !dto.grid?.length) {
      throw new BadRequestException(
        'Atividade de caça palavras requer uma grade',
      );
    }

    return await this.prisma.activity.create({
      data: {
        title: dto.title,
        description: dto.description,
        type: dto.type || ActivityType.MULTIPLE_CHOICE,
        educationLevel: dto.educationLevel,
        gradeGroup: dto.gradeGroup || null,
        grade: dto.grade || null,
        highSchoolYear: dto.highSchoolYear || null,
        professorId,
        media: { create: this.toMediaData(dto.media) },
        ...(dto.type === ActivityType.MULTIPLE_CHOICE && {
          questions: {
            create: this.toQuestionData(dto.questions),
          },
        }),
        ...(dto.type === ActivityType.WORD_SEARCH && {
          wordSearch: {
            create: {
              grid: dto.grid,
              words: dto.words || [],
              orientation: dto.orientation || [],
              positions: dto.positions || [],
            },
          },
        }),
      },
      include: ACTIVITY_INCLUDE,
    });
  }

  async findAll(userId: string, userRole: string, skip = 0, take = 10) {
    if (userRole === Role.PROFESSOR) {
      return await this.prisma.activity.findMany({
        where: {
          professorId: userId,
        },
        include: ACTIVITY_INCLUDE,
        orderBy: {
          createdAt: 'desc',
        },
        skip,
        take,
      });
    }

    const student = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        educationLevel: true,
        gradeGroup: true,
        grade: true,
        highSchoolYear: true,
      },
    });
    if (
      !student ||
      student.educationLevel === null ||
      student.gradeGroup === null
    ) {
      throw new BadRequestException('O perfil do aluno não possui etapa e ano escolar');
    }
    const studentProfile = {
      educationLevel: student.educationLevel,
      gradeGroup: student.gradeGroup,
      grade: student.grade,
      highSchoolYear: student.highSchoolYear,
    };

    const submissions = await this.prisma.submission.findMany({
      where: {
        studentId: userId,
      },
      select: {
        activityId: true,
      },
    });

    const answeredIds = submissions.map((s) => s.activityId);

    const activities = await this.prisma.activity.findMany({
      where: {
        ...this.getStudentActivityFilter(studentProfile),
        id: {
          notIn: answeredIds,
        },
      },
      include: ACTIVITY_INCLUDE,
      orderBy: {
        createdAt: 'desc',
      },
      skip,
      take,
    });

    return activities.map((a) => this.hideAnswers(a));
  }

  async findGuestActivities(name: string, gradeGroup: GradeGroup, grade: Grade) {
    this.assertGuestGradeGroup(gradeGroup, grade);
    const guest = this.getGuestActivityFilter(name, gradeGroup, grade);
    const activities = await this.prisma.activity.findMany({
      where: { ...guest.activity, submissions: { none: guest.submission } },
      include: ACTIVITY_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });

    return activities.map((activity) => this.hideAnswers(activity));
  }

  async findOneForGuest(id: string, name: string, gradeGroup: GradeGroup, grade: Grade) {
    this.assertGuestGradeGroup(gradeGroup, grade);
    const guest = this.getGuestActivityFilter(name, gradeGroup, grade);
    const activity = await this.prisma.activity.findFirst({
      where: { id, ...guest.activity, submissions: { none: guest.submission } },
      include: ACTIVITY_INCLUDE,
    });
    if (!activity) throw new NotFoundException('Atividade não encontrada');
    return this.hideAnswers(activity);
  }

  private getGuestActivityFilter(name: string, gradeGroup: GradeGroup, grade: Grade) {
    const key = guestNameKey(name);
    if (!key) throw new BadRequestException('Informe seu nome');

    const activity: Prisma.ActivityWhereInput = {
      status: 'PUBLISHED',
      educationLevel: EducationLevel.ENSINO_FUNDAMENTAL,
      grade,
      OR: [{ gradeGroup }, { gradeGroup: null }],
    };

    const submission: Prisma.SubmissionWhereInput = {
      studentId: null,
      guestGradeGroup: gradeGroup,
      guestGrade: grade,
      OR: [
        { guestNameKey: key },
        { guestNameKey: null, guestName: { equals: cleanGuestName(name), mode: 'insensitive' } },
      ],
    };

    return { activity, submission, key };
  }

  async findOneForUser(id: string, userId: string, userRole: string) {
    const activity = await this.findOne(id);

    if (userRole === Role.PROFESSOR) {
      if (activity.professorId !== userId) {
        throw new ForbiddenException('Você não tem permissão para ver esta atividade');
      }
      return activity;
    }

    if (activity.status !== 'PUBLISHED') {
      throw new NotFoundException('Atividade não encontrada');
    }

    const student = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        educationLevel: true,
        gradeGroup: true,
        grade: true,
        highSchoolYear: true,
      },
    });
    if (
      !student ||
      student.educationLevel === null ||
      student.gradeGroup === null
    ) {
      throw new BadRequestException('O perfil do aluno não possui etapa e ano escolar');
    }
    this.assertActivityMatchesStudent(activity, {
      educationLevel: student.educationLevel,
      gradeGroup: student.gradeGroup,
      grade: student.grade,
      highSchoolYear: student.highSchoolYear,
    });

    return this.hideAnswers(activity);
  }

  private getStudentActivityFilter(student: {
    educationLevel: EducationLevel;
    gradeGroup: GradeGroup;
    grade: Grade | null;
    highSchoolYear: HighSchoolGrade | null;
  }): Prisma.ActivityWhereInput {
    const yearFilter = student.grade
      ? { OR: [{ grade: student.grade }, { grade: null }] }
      : {
          OR: [
            { highSchoolYear: student.highSchoolYear },
            { highSchoolYear: null },
          ],
        };

    return {
      status: 'PUBLISHED',
      educationLevel: student.educationLevel,
      OR: [
        { gradeGroup: null, ...yearFilter },
        { gradeGroup: student.gradeGroup, ...yearFilter },
      ],
    };
  }

  private assertActivityMatchesStudent(
    activity: ActivityWithRelations,
    student: {
      educationLevel: EducationLevel;
      gradeGroup: GradeGroup;
      grade: Grade | null;
      highSchoolYear: HighSchoolGrade | null;
    },
  ) {
    const matchesEducation = activity.educationLevel === student.educationLevel;
    const matchesGroup =
      activity.gradeGroup === null || activity.gradeGroup === student.gradeGroup;
    const matchesYear =
      student.grade
        ? activity.grade === null || activity.grade === student.grade
        : activity.highSchoolYear === null ||
          activity.highSchoolYear === student.highSchoolYear;

    if (!matchesEducation || !matchesGroup || !matchesYear) {
      throw new NotFoundException('Atividade não encontrada');
    }
  }

  async findOne(id: string): Promise<ActivityWithRelations> {
    const activity = await this.prisma.activity.findUnique({
      where: { id },
      include: ACTIVITY_INCLUDE,
    });

    if (!activity) {
      throw new NotFoundException('Atividade não encontrada');
    }

    return activity;
  }

  async update(
    id: string,
    professorId: string,
    dto: UpdateActivityDTO,
  ) {
    const activity = await this.findOne(id);

    if (activity.professorId !== professorId) {
      throw new ForbiddenException(
        'Você não tem permissão para editar esta atividade',
      );
    }

    this.logger.log(`Atualizando atividade ${id}`);

    const updatedData: Prisma.ActivityUpdateInput = {
      title: dto.title || activity.title,
      description: dto.description || activity.description,
    };

    if (dto.questions) {
      if (activity.type === ActivityType.MULTIPLE_CHOICE && !dto.questions.length) {
        throw new BadRequestException('Atividade de múltipla escolha requer questões');
      }
      updatedData.questions = {
        deleteMany: {},
        create: this.toQuestionData(dto.questions),
      };
    }

    if (dto.media) {
      updatedData.media = {
        deleteMany: {},
        create: this.toMediaData(dto.media),
      };
    }

    if (dto.grid && activity.wordSearch) {
      updatedData.wordSearch = {
        update: {
          grid: dto.grid,
          words: dto.words || [],
          orientation: dto.orientation || [],
          positions: dto.positions || [],
        },
      };
    }

    return await this.prisma.activity.update({
      where: { id },
      data: updatedData,
      include: ACTIVITY_INCLUDE,
    });
  }

  async delete(id: string, professorId: string) {
    const activity = await this.findOne(id);

    if (activity.professorId !== professorId) {
      throw new ForbiddenException(
        'Você não tem permissão para deletar esta atividade',
      );
    }

    this.logger.log(`Deletando atividade ${id}`);

    return await this.prisma.activity.delete({
      where: { id },
    });
  }

  async submit(
    activityId: string,
    studentId: string,
    dto: SubmitActivityDTO,
  ) {
    const exists = await this.prisma.submission.findFirst({
      where: {
        activityId,
        studentId,
      },
    });

    if (exists) {
      throw new BadRequestException('Você já respondeu esta atividade.');
    }

    const activity = await this.findOne(activityId);

    if (activity.status !== 'PUBLISHED') {
      throw new BadRequestException('Atividade não está publicada');
    }

    const student = await this.prisma.user.findUnique({
      where: { id: studentId },
      select: {
        educationLevel: true,
        gradeGroup: true,
        grade: true,
        highSchoolYear: true,
      },
    });
    if (
      !student ||
      student.educationLevel === null ||
      student.gradeGroup === null
    ) {
      throw new BadRequestException('O perfil do aluno não possui etapa e ano escolar');
    }
    this.assertActivityMatchesStudent(activity, {
      educationLevel: student.educationLevel,
      gradeGroup: student.gradeGroup,
      grade: student.grade,
      highSchoolYear: student.highSchoolYear,
    });

    this.logger.log(
      `Aluno ${studentId} submetendo resposta para atividade ${activityId}`,
    );

    return this.submitAnswers(activity, dto, { studentId });
  }

  async submitGuest(activityId: string, dto: GuestSubmitActivityDTO) {
    this.assertGuestGradeGroup(dto.gradeGroup, dto.grade);
    const guest = this.getGuestActivityFilter(dto.name, dto.gradeGroup, dto.grade);
    const activity = await this.prisma.activity.findFirst({
      where: { id: activityId, ...guest.activity },
      include: ACTIVITY_INCLUDE,
    });
    if (!activity) throw new NotFoundException('Atividade não encontrada');

    const duplicateMessage = 'Esta atividade já foi respondida com este nome e ano escolar.';
    const exists = await this.prisma.submission.findFirst({
      where: { activityId, ...guest.submission },
    });
    if (exists) throw new BadRequestException(duplicateMessage);

    const receipt = randomBytes(32).toString('hex');
    try {
      const submission = await this.submitAnswers(activity, dto, {
        guestName: cleanGuestName(dto.name),
        guestNameKey: guest.key,
        guestGradeGroup: dto.gradeGroup,
        guestGrade: dto.grade,
        guestResultHash: hashReceipt(receipt),
      });
      return { id: submission.id, receipt };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new BadRequestException(duplicateMessage);
      }
      throw error;
    }
  }

  private assertGuestGradeGroup(gradeGroup: GradeGroup, grade: Grade) {
    this.assertFundamentalGradeGroup(gradeGroup, grade);
  }

  private assertFundamentalGradeGroup(gradeGroup: GradeGroup, grade: Grade) {
    const initialGrades: Grade[] = [
      Grade.PRIMEIRO_ANO,
      Grade.SEGUNDO_ANO,
      Grade.TERCEIRO_ANO,
      Grade.QUARTO_ANO,
      Grade.QUINTO_ANO,
    ];
    const belongsToGroup =
      gradeGroup === GradeGroup.ANOS_INICIAIS
        ? initialGrades.includes(grade)
        : gradeGroup === GradeGroup.ANOS_FINAIS &&
          !initialGrades.includes(grade);

    if (!belongsToGroup) {
      throw new BadRequestException(
        'O ano informado não corresponde aos anos iniciais ou finais selecionados',
      );
    }
  }

  private submitAnswers(
    activity: ActivityWithRelations,
    dto: SubmitActivityDTO,
    identity: SubmissionIdentity,
  ) {
    if (activity.type === ActivityType.MULTIPLE_CHOICE) {
      return this.submitMultipleChoice(activity, identity, dto.selectedOptions ?? dto.answers?.map((answer) => [answer]) ?? []);
    } else if (activity.type === ActivityType.WORD_SEARCH) {
      return this.submitWordSearch(activity, identity, dto.foundWords || []);
    }

    throw new BadRequestException('Tipo de atividade não suportado');
  }

  private async submitMultipleChoice(
    activity: ActivityWithRelations,
    identity: SubmissionIdentity,
    selectedOptions: number[][],
  ) {
    if (selectedOptions.length !== activity.questions.length) {
      throw new BadRequestException('Número de respostas inválido');
    }

    let score = 0;
    activity.questions.forEach((question, index) => {
      const selection = selectedOptions[index];
      if (!Array.isArray(selection) || !selection.length ||
          (!question.multipleSelection && selection.length !== 1) ||
          selection.length > question.options.length ||
          selection.some((option) => !Number.isInteger(option) || option < 0 || option >= question.options.length) ||
          new Set(selection).size !== selection.length) {
        throw new BadRequestException(`Seleção inválida na questão ${index + 1}`);
      }

      if (matchesCorrectOptions(selection, getCorrectOptions(question))) {
        score++;
      }
    });

    return this.prisma.submission.create({
      data: {
        activityId: activity.id,
        answers: selectedOptions.map((selection) => selection[0]),
        selectedOptions,
        score,
        ...identity,
      },
    });
  }

  private async submitWordSearch(
    activity: ActivityWithRelations,
    identity: SubmissionIdentity,
    foundWords: string[],
  ) {
    const wordSearch = activity.wordSearch;

    if (!wordSearch) {
      throw new BadRequestException('Atividade de caça palavras inválida');
    }

    let score = 0;
    foundWords.forEach((word) => {
      if (wordSearch.words.includes(word)) {
        score++;
      }
    });

    const maxScore = wordSearch.words.length;

    return await this.prisma.submission.create({
      data: {
        activityId: activity.id,
        foundWords,
        score: Math.round((score / maxScore) * 100),
        ...identity,
      },
    });
  }

  async publishActivity(id: string, professorId: string) {
    const activity = await this.findOne(id);

    if (activity.professorId !== professorId) {
      throw new ForbiddenException(
        'Você não tem permissão para publicar esta atividade',
      );
    }

    this.logger.log(`Publicando atividade ${id}`);

    return await this.prisma.activity.update({
      where: { id },
      data: { status: 'PUBLISHED' },
    });
  }

  async getStudentResults(studentId: string, skip = 0, take = 10) {
    const results = await this.prisma.submission.findMany({
      where: {
        studentId,
      },
      include: {
        activity: true,
      },
      orderBy: {
        createdAt: 'desc',
      },
      skip,
      take,
    });
    return results.map(({ activity, ...result }) => {
      const { guestNames: _guestNames, guestNameKeys: _guestNameKeys, ...studentActivity } = activity;
      return { ...result, activity: studentActivity };
    });
  }

  async getGuestResults(dto: GuestResultsDTO) {
    this.assertGuestGradeGroup(dto.gradeGroup, dto.grade);
    const guest = this.getGuestActivityFilter(dto.name, dto.gradeGroup, dto.grade);
    if (!dto.receipts.length) return [];

    const results = await this.prisma.submission.findMany({
      where: {
        studentId: null,
        guestGradeGroup: dto.gradeGroup,
        guestGrade: dto.grade,
        guestResultHash: { in: dto.receipts.map(hashReceipt) },
      },
      select: {
        id: true,
        guestName: true,
        status: true,
        score: true,
        feedback: true,
        correctedAt: true,
        createdAt: true,
        activity: {
          select: { title: true, description: true, type: true, _count: { select: { questions: true } } },
        },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
    });
    return results.flatMap(({ guestName, ...result }) =>
      guestName && guestNameKey(guestName) === guest.key ? [result] : [],
    );
  }

  async issueGuestReceipt(id: string, professorId: string) {
    const submission = await this.prisma.submission.findFirst({
      where: { id, studentId: null, activity: { professorId } },
      select: { guestName: true, guestGradeGroup: true, guestGrade: true, guestResultHash: true },
    });
    if (!submission) throw new NotFoundException('Entrega de visitante não encontrada');
    if (!submission.guestName || !submission.guestGrade || !submission.guestGradeGroup) {
      throw new BadRequestException('A entrega não tem nome e ano escolar registrados');
    }
    this.assertGuestGradeGroup(submission.guestGradeGroup, submission.guestGrade);

    const receipt = randomBytes(32).toString('hex');
    const updated = await this.prisma.submission.updateMany({
      where: { id, guestResultHash: submission.guestResultHash, activity: { professorId } },
      data: { guestResultHash: hashReceipt(receipt) },
    });
    if (!updated.count) {
      throw new ConflictException('O código mudou. Recarregue as respostas e tente novamente.');
    }
    return { receipt };
  }

  async getProfessorResults(professorId: string, skip = 0, take = 10) {
    const results = await this.findProfessorSubmissions(professorId, { skip, take });
    return results.map(({ guestResultHash, ...result }) => ({
      ...result,
      hasGuestReceipt: Boolean(guestResultHash),
    }));
  }

  async exportProfessorResults(professorId: string) {
    return createResultsCsv(await this.findProfessorSubmissions(professorId));
  }

  private findProfessorSubmissions(professorId: string, page?: { skip: number; take: number }) {
    return this.prisma.submission.findMany({
      where: { activity: { professorId } },
      include: professorResultsInclude,
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      ...page,
    });
  }

  async correctSubmission(
    id: string,
    professorId: string,
    dto: CorrectSubmissionDTO,
  ) {
    const submission = await this.prisma.submission.findUnique({
      where: { id },
      include: { activity: true },
    });

    if (!submission) {
      throw new NotFoundException('Submission não encontrada');
    }

    if (submission.activity.professorId !== professorId) {
      throw new ForbiddenException(
        'Você não tem permissão para corrigir este submission',
      );
    }

    this.logger.log(`Corrigindo submission ${id}`);

    return await this.prisma.submission.update({
      where: { id },
      data: {
        score: dto.score,
        feedback: dto.feedback,
        status: 'CORRECTED',
        correctedAt: new Date(),
      },
    });
  }

  private toMediaData(media?: ActivityMediaDTO[]) {
    return (media || []).map((m, index) => ({
      type: m.type,
      url: m.url,
      caption: m.caption || null,
      mimeType: m.mimeType || null,
      order: index,
    }));
  }

  private toQuestionData(questions: CreateQuestionDTO[] = []) {
    return questions.map((question, position) => {
      const reference = `Questão ${position + 1}`;
      const options = question.options.map((option) => option.trim());
      const optionImageUrls = question.optionImageUrls ?? [];
      const optionAudioUrls = question.optionAudioUrls ?? [];
      if (!question.statement.trim() && !question.imageUrl && !question.audioUrl) {
        throw new BadRequestException(`${reference}: informe texto, imagem ou áudio no enunciado`);
      }
      if ([optionImageUrls, optionAudioUrls].some((urls) =>
        urls.length > options.length || urls.some((url) => url && !MEDIA_URL_REGEX.test(url)),
      )) {
        throw new BadRequestException(`${reference}: links de mídia das alternativas inválidos`);
      }
      if (options.some((text, index) => !text && !optionImageUrls[index] && !optionAudioUrls[index])) {
        throw new BadRequestException(`${reference}: preencha todas as alternativas com texto, imagem ou áudio`);
      }

      const correct = question.correctOptions ?? (question.answer === undefined ? [] : [question.answer]);
      if (!correct.length || (!question.multipleSelection && correct.length !== 1) ||
          correct.some((option) => option < 0 || option >= options.length) ||
          new Set(correct).size !== correct.length) {
        throw new BadRequestException(`${reference}: marque alternativas corretas válidas`);
      }

      return {
        statement: question.statement.trim(),
        options,
        position,
        answer: correct[0],
        multipleSelection: question.multipleSelection ?? false,
        correctOptions: correct,
        imageUrl: question.imageUrl || null,
        audioUrl: question.audioUrl || null,
        optionImageUrls,
        optionAudioUrls,
      };
    });
  }

  // Remove o gabarito antes de enviar a atividade para alunos
  private hideAnswers(activity: ActivityWithRelations) {
    const { wordSearch, guestNames: _guestNames, guestNameKeys: _guestNameKeys, ...studentActivity } = activity;
    return {
      ...studentActivity,
      questions: activity.questions.map(({ answer: _answer, correctOptions: _correctOptions, ...q }) => q),
      wordSearch: wordSearch ? { grid: wordSearch.grid, words: wordSearch.words } : null,
    };
  }
}
