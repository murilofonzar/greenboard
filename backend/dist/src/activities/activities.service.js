"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var ActivitiesService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.ActivitiesService = void 0;
const node_crypto_1 = require("node:crypto");
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../prisma/prisma.service");
const activity_relations_1 = require("./activity-relations");
const results_csv_1 = require("./results-csv");
const question_answers_1 = require("./question-answers");
const create_activity_dto_1 = require("./dto/create-activity.dto");
const client_1 = require("@prisma/client");
const cleanGuestName = (name) => name.normalize('NFC').trim().replace(/\s+/g, ' ');
const guestNameKey = (name) => cleanGuestName(name).toLowerCase();
const hashReceipt = (receipt) => (0, node_crypto_1.createHash)('sha256').update(receipt).digest('hex');
let ActivitiesService = ActivitiesService_1 = class ActivitiesService {
    prisma;
    logger = new common_1.Logger(ActivitiesService_1.name);
    constructor(prisma) {
        this.prisma = prisma;
    }
    async create(dto, professorId) {
        this.logger.log(`Criando atividade: ${dto.title} para professor ${professorId}`);
        if (dto.educationLevel === client_1.EducationLevel.ENSINO_FUNDAMENTAL &&
            dto.gradeGroup &&
            dto.grade) {
            this.assertFundamentalGradeGroup(dto.gradeGroup, dto.grade);
        }
        if (dto.type === client_1.ActivityType.MULTIPLE_CHOICE && !dto.questions?.length) {
            throw new common_1.BadRequestException('Atividade de múltipla escolha requer questões');
        }
        if (dto.type === client_1.ActivityType.WORD_SEARCH && !dto.grid?.length) {
            throw new common_1.BadRequestException('Atividade de caça palavras requer uma grade');
        }
        return await this.prisma.activity.create({
            data: {
                title: dto.title,
                description: dto.description,
                type: dto.type || client_1.ActivityType.MULTIPLE_CHOICE,
                educationLevel: dto.educationLevel,
                gradeGroup: dto.gradeGroup || null,
                grade: dto.grade || null,
                highSchoolYear: dto.highSchoolYear || null,
                professorId,
                media: { create: this.toMediaData(dto.media) },
                ...(dto.type === client_1.ActivityType.MULTIPLE_CHOICE && {
                    questions: {
                        create: this.toQuestionData(dto.questions),
                    },
                }),
                ...(dto.type === client_1.ActivityType.WORD_SEARCH && {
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
            include: activity_relations_1.activityRelations,
        });
    }
    async findAll(userId, userRole, skip = 0, take = 10) {
        if (userRole === client_1.Role.PROFESSOR) {
            return await this.prisma.activity.findMany({
                where: {
                    professorId: userId,
                },
                include: activity_relations_1.activityRelations,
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
        if (!student ||
            student.educationLevel === null ||
            student.gradeGroup === null) {
            throw new common_1.BadRequestException('O perfil do aluno não possui etapa e ano escolar');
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
            include: activity_relations_1.activityRelations,
            orderBy: {
                createdAt: 'desc',
            },
            skip,
            take,
        });
        return activities.map((a) => this.hideAnswers(a));
    }
    async findGuestActivities(name, gradeGroup, grade) {
        this.assertGuestGradeGroup(gradeGroup, grade);
        const guest = this.getGuestActivityFilter(name, gradeGroup, grade);
        const activities = await this.prisma.activity.findMany({
            where: { ...guest.activity, submissions: { none: guest.submission } },
            include: activity_relations_1.activityRelations,
            orderBy: { createdAt: 'desc' },
        });
        return activities.map((activity) => this.hideAnswers(activity));
    }
    async findOneForGuest(id, name, gradeGroup, grade) {
        this.assertGuestGradeGroup(gradeGroup, grade);
        const guest = this.getGuestActivityFilter(name, gradeGroup, grade);
        const activity = await this.prisma.activity.findFirst({
            where: { id, ...guest.activity, submissions: { none: guest.submission } },
            include: activity_relations_1.activityRelations,
        });
        if (!activity)
            throw new common_1.NotFoundException('Atividade não encontrada');
        return this.hideAnswers(activity);
    }
    getGuestActivityFilter(name, gradeGroup, grade) {
        const key = guestNameKey(name);
        if (!key)
            throw new common_1.BadRequestException('Informe seu nome');
        const activity = {
            status: 'PUBLISHED',
            educationLevel: client_1.EducationLevel.ENSINO_FUNDAMENTAL,
            grade,
            OR: [{ gradeGroup }, { gradeGroup: null }],
        };
        const submission = {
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
    async findOneForUser(id, userId, userRole) {
        const activity = await this.findOne(id);
        if (userRole === client_1.Role.PROFESSOR) {
            if (activity.professorId !== userId) {
                throw new common_1.ForbiddenException('Você não tem permissão para ver esta atividade');
            }
            return activity;
        }
        if (activity.status !== 'PUBLISHED') {
            throw new common_1.NotFoundException('Atividade não encontrada');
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
        if (!student ||
            student.educationLevel === null ||
            student.gradeGroup === null) {
            throw new common_1.BadRequestException('O perfil do aluno não possui etapa e ano escolar');
        }
        this.assertActivityMatchesStudent(activity, {
            educationLevel: student.educationLevel,
            gradeGroup: student.gradeGroup,
            grade: student.grade,
            highSchoolYear: student.highSchoolYear,
        });
        return this.hideAnswers(activity);
    }
    getStudentActivityFilter(student) {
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
    assertActivityMatchesStudent(activity, student) {
        const matchesEducation = activity.educationLevel === student.educationLevel;
        const matchesGroup = activity.gradeGroup === null || activity.gradeGroup === student.gradeGroup;
        const matchesYear = student.grade
            ? activity.grade === null || activity.grade === student.grade
            : activity.highSchoolYear === null ||
                activity.highSchoolYear === student.highSchoolYear;
        if (!matchesEducation || !matchesGroup || !matchesYear) {
            throw new common_1.NotFoundException('Atividade não encontrada');
        }
    }
    async findOne(id) {
        const activity = await this.prisma.activity.findUnique({
            where: { id },
            include: activity_relations_1.activityRelations,
        });
        if (!activity) {
            throw new common_1.NotFoundException('Atividade não encontrada');
        }
        return activity;
    }
    async update(id, professorId, dto) {
        const activity = await this.findOne(id);
        if (activity.professorId !== professorId) {
            throw new common_1.ForbiddenException('Você não tem permissão para editar esta atividade');
        }
        this.logger.log(`Atualizando atividade ${id}`);
        const updatedData = {
            title: dto.title || activity.title,
            description: dto.description || activity.description,
        };
        if (dto.questions) {
            if (activity.type === client_1.ActivityType.MULTIPLE_CHOICE && !dto.questions.length) {
                throw new common_1.BadRequestException('Atividade de múltipla escolha requer questões');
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
            include: activity_relations_1.activityRelations,
        });
    }
    async delete(id, professorId) {
        const activity = await this.findOne(id);
        if (activity.professorId !== professorId) {
            throw new common_1.ForbiddenException('Você não tem permissão para deletar esta atividade');
        }
        this.logger.log(`Deletando atividade ${id}`);
        return await this.prisma.activity.delete({
            where: { id },
        });
    }
    async submit(activityId, studentId, dto) {
        const exists = await this.prisma.submission.findFirst({
            where: {
                activityId,
                studentId,
            },
        });
        if (exists) {
            throw new common_1.BadRequestException('Você já respondeu esta atividade.');
        }
        const activity = await this.findOne(activityId);
        if (activity.status !== 'PUBLISHED') {
            throw new common_1.BadRequestException('Atividade não está publicada');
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
        if (!student ||
            student.educationLevel === null ||
            student.gradeGroup === null) {
            throw new common_1.BadRequestException('O perfil do aluno não possui etapa e ano escolar');
        }
        this.assertActivityMatchesStudent(activity, {
            educationLevel: student.educationLevel,
            gradeGroup: student.gradeGroup,
            grade: student.grade,
            highSchoolYear: student.highSchoolYear,
        });
        this.logger.log(`Aluno ${studentId} submetendo resposta para atividade ${activityId}`);
        return this.submitAnswers(activity, dto, { studentId });
    }
    async submitGuest(activityId, dto) {
        this.assertGuestGradeGroup(dto.gradeGroup, dto.grade);
        const guest = this.getGuestActivityFilter(dto.name, dto.gradeGroup, dto.grade);
        const activity = await this.prisma.activity.findFirst({
            where: { id: activityId, ...guest.activity },
            include: activity_relations_1.activityRelations,
        });
        if (!activity)
            throw new common_1.NotFoundException('Atividade não encontrada');
        const duplicateMessage = 'Esta atividade já foi respondida com este nome e ano escolar.';
        const exists = await this.prisma.submission.findFirst({
            where: { activityId, ...guest.submission },
        });
        if (exists)
            throw new common_1.BadRequestException(duplicateMessage);
        const receipt = (0, node_crypto_1.randomBytes)(32).toString('hex');
        try {
            const submission = await this.submitAnswers(activity, dto, {
                guestName: cleanGuestName(dto.name),
                guestNameKey: guest.key,
                guestGradeGroup: dto.gradeGroup,
                guestGrade: dto.grade,
                guestResultHash: hashReceipt(receipt),
            });
            return { id: submission.id, receipt };
        }
        catch (error) {
            if (error instanceof client_1.Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
                throw new common_1.BadRequestException(duplicateMessage);
            }
            throw error;
        }
    }
    assertGuestGradeGroup(gradeGroup, grade) {
        this.assertFundamentalGradeGroup(gradeGroup, grade);
    }
    assertFundamentalGradeGroup(gradeGroup, grade) {
        const initialGrades = [
            client_1.Grade.PRIMEIRO_ANO,
            client_1.Grade.SEGUNDO_ANO,
            client_1.Grade.TERCEIRO_ANO,
            client_1.Grade.QUARTO_ANO,
            client_1.Grade.QUINTO_ANO,
        ];
        const belongsToGroup = gradeGroup === client_1.GradeGroup.ANOS_INICIAIS
            ? initialGrades.includes(grade)
            : gradeGroup === client_1.GradeGroup.ANOS_FINAIS &&
                !initialGrades.includes(grade);
        if (!belongsToGroup) {
            throw new common_1.BadRequestException('O ano informado não corresponde aos anos iniciais ou finais selecionados');
        }
    }
    submitAnswers(activity, dto, identity) {
        if (activity.type === client_1.ActivityType.MULTIPLE_CHOICE) {
            return this.submitMultipleChoice(activity, identity, dto.selectedOptions ?? dto.answers?.map((answer) => [answer]) ?? []);
        }
        else if (activity.type === client_1.ActivityType.WORD_SEARCH) {
            return this.submitWordSearch(activity, identity, dto.foundWords || []);
        }
        throw new common_1.BadRequestException('Tipo de atividade não suportado');
    }
    async submitMultipleChoice(activity, identity, selectedOptions) {
        if (selectedOptions.length !== activity.questions.length) {
            throw new common_1.BadRequestException('Número de respostas inválido');
        }
        let score = 0;
        activity.questions.forEach((question, index) => {
            const selection = selectedOptions[index];
            if (!Array.isArray(selection) || !selection.length ||
                (!question.multipleSelection && selection.length !== 1) ||
                selection.length > question.options.length ||
                selection.some((option) => !Number.isInteger(option) || option < 0 || option >= question.options.length) ||
                new Set(selection).size !== selection.length) {
                throw new common_1.BadRequestException(`Seleção inválida na questão ${index + 1}`);
            }
            if ((0, question_answers_1.matchesCorrectOptions)(selection, (0, question_answers_1.getCorrectOptions)(question))) {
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
    async submitWordSearch(activity, identity, foundWords) {
        const wordSearch = activity.wordSearch;
        if (!wordSearch) {
            throw new common_1.BadRequestException('Atividade de caça palavras inválida');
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
    async publishActivity(id, professorId) {
        const activity = await this.findOne(id);
        if (activity.professorId !== professorId) {
            throw new common_1.ForbiddenException('Você não tem permissão para publicar esta atividade');
        }
        this.logger.log(`Publicando atividade ${id}`);
        return await this.prisma.activity.update({
            where: { id },
            data: { status: 'PUBLISHED' },
        });
    }
    async getStudentResults(studentId, skip = 0, take = 10) {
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
    async getGuestResults(dto) {
        this.assertGuestGradeGroup(dto.gradeGroup, dto.grade);
        const guest = this.getGuestActivityFilter(dto.name, dto.gradeGroup, dto.grade);
        if (!dto.receipts.length)
            return [];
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
        return results.flatMap(({ guestName, ...result }) => guestName && guestNameKey(guestName) === guest.key ? [result] : []);
    }
    async issueGuestReceipt(id, professorId) {
        const submission = await this.prisma.submission.findFirst({
            where: { id, studentId: null, activity: { professorId } },
            select: { guestName: true, guestGradeGroup: true, guestGrade: true, guestResultHash: true },
        });
        if (!submission)
            throw new common_1.NotFoundException('Entrega de visitante não encontrada');
        if (!submission.guestName || !submission.guestGrade || !submission.guestGradeGroup) {
            throw new common_1.BadRequestException('A entrega não tem nome e ano escolar registrados');
        }
        this.assertGuestGradeGroup(submission.guestGradeGroup, submission.guestGrade);
        const receipt = (0, node_crypto_1.randomBytes)(32).toString('hex');
        const updated = await this.prisma.submission.updateMany({
            where: { id, guestResultHash: submission.guestResultHash, activity: { professorId } },
            data: { guestResultHash: hashReceipt(receipt) },
        });
        if (!updated.count) {
            throw new common_1.ConflictException('O código mudou. Recarregue as respostas e tente novamente.');
        }
        return { receipt };
    }
    async getProfessorResults(professorId, skip = 0, take = 10) {
        const results = await this.findProfessorSubmissions(professorId, { skip, take });
        return results.map(({ guestResultHash, ...result }) => ({
            ...result,
            hasGuestReceipt: Boolean(guestResultHash),
        }));
    }
    async exportProfessorResults(professorId) {
        return (0, results_csv_1.createResultsCsv)(await this.findProfessorSubmissions(professorId));
    }
    findProfessorSubmissions(professorId, page) {
        return this.prisma.submission.findMany({
            where: { activity: { professorId } },
            include: results_csv_1.professorResultsInclude,
            orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
            ...page,
        });
    }
    async correctSubmission(id, professorId, dto) {
        const submission = await this.prisma.submission.findUnique({
            where: { id },
            include: { activity: true },
        });
        if (!submission) {
            throw new common_1.NotFoundException('Submission não encontrada');
        }
        if (submission.activity.professorId !== professorId) {
            throw new common_1.ForbiddenException('Você não tem permissão para corrigir este submission');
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
    toMediaData(media) {
        return (media || []).map((m, index) => ({
            type: m.type,
            url: m.url,
            caption: m.caption || null,
            mimeType: m.mimeType || null,
            order: index,
        }));
    }
    toQuestionData(questions = []) {
        return questions.map((question, position) => {
            const reference = `Questão ${position + 1}`;
            const options = question.options.map((option) => option.trim());
            const optionImageUrls = question.optionImageUrls ?? [];
            const optionAudioUrls = question.optionAudioUrls ?? [];
            if (!question.statement.trim() && !question.imageUrl && !question.audioUrl) {
                throw new common_1.BadRequestException(`${reference}: informe texto, imagem ou áudio no enunciado`);
            }
            if ([optionImageUrls, optionAudioUrls].some((urls) => urls.length > options.length || urls.some((url) => url && !create_activity_dto_1.MEDIA_URL_REGEX.test(url)))) {
                throw new common_1.BadRequestException(`${reference}: links de mídia das alternativas inválidos`);
            }
            if (options.some((text, index) => !text && !optionImageUrls[index] && !optionAudioUrls[index])) {
                throw new common_1.BadRequestException(`${reference}: preencha todas as alternativas com texto, imagem ou áudio`);
            }
            const correct = question.correctOptions ?? (question.answer === undefined ? [] : [question.answer]);
            if (!correct.length || (!question.multipleSelection && correct.length !== 1) ||
                correct.some((option) => option < 0 || option >= options.length) ||
                new Set(correct).size !== correct.length) {
                throw new common_1.BadRequestException(`${reference}: marque alternativas corretas válidas`);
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
    hideAnswers(activity) {
        const { wordSearch, guestNames: _guestNames, guestNameKeys: _guestNameKeys, ...studentActivity } = activity;
        return {
            ...studentActivity,
            questions: activity.questions.map(({ answer: _answer, correctOptions: _correctOptions, ...q }) => q),
            wordSearch: wordSearch ? { grid: wordSearch.grid, words: wordSearch.words } : null,
        };
    }
};
exports.ActivitiesService = ActivitiesService;
exports.ActivitiesService = ActivitiesService = ActivitiesService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], ActivitiesService);
//# sourceMappingURL=activities.service.js.map