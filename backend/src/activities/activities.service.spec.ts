import { Test, TestingModule } from '@nestjs/testing';
import { ActivitiesService } from './activities.service';
import { PrismaService } from '../prisma/prisma.service';

describe('ActivitiesService', () => {
  let service: ActivitiesService;
  const findUniqueActivity = jest.fn();

  beforeEach(async () => {
    findUniqueActivity.mockReset();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ActivitiesService,
        {
          provide: PrismaService,
          useValue: { activity: { findUnique: findUniqueActivity, findFirst: findUniqueActivity } },
        },
      ],
    }).compile();

    service = module.get<ActivitiesService>(ActivitiesService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('returns only the grid and words to guests while preserving the owner view', async () => {
    const wordSearch = {
      id: 'puzzle',
      grid: ['CAT'],
      words: ['CAT'],
      positions: ['0,0,0,2'],
      orientation: ['horizontal'],
    };
    findUniqueActivity.mockResolvedValue({
      id: 'activity',
      professorId: 'teacher',
      status: 'PUBLISHED',
      educationLevel: 'ENSINO_FUNDAMENTAL',
      gradeGroup: 'ANOS_INICIAIS',
      grade: 'PRIMEIRO_ANO',
      questions: [],
      guestNames: ['Ana Silva'],
      guestNameKeys: ['ana silva'],
      wordSearch,
    });

    const guest = await service.findOneForGuest('activity', ' Ana  SILVA ', 'ANOS_INICIAIS', 'PRIMEIRO_ANO');
    expect(findUniqueActivity).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        grade: 'PRIMEIRO_ANO',
        submissions: { none: expect.objectContaining({
          OR: expect.arrayContaining([{ guestNameKey: 'ana silva' }]),
        }) },
      }),
    }));
    const owner = await service.findOneForUser('activity', 'teacher', 'PROFESSOR');

    expect(guest.wordSearch).toEqual({ grid: ['CAT'], words: ['CAT'] });
    expect(guest).not.toHaveProperty('guestNames');
    expect(owner.wordSearch).toEqual(wordSearch);
  });

  it('rejects a guest year that does not match the chosen school stage', async () => {
    await expect(service.findOneForGuest('activity', 'Ana Silva', 'ANOS_INICIAIS', 'SEXTO_ANO'))
      .rejects.toThrow('não corresponde');
    expect(findUniqueActivity).not.toHaveBeenCalled();
  });
});
