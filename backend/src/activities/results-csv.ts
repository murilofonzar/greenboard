import { ActivityType, Grade, HighSchoolGrade, Prisma } from '@prisma/client';
import { getCorrectOptions, matchesCorrectOptions } from './question-answers';
import { activityRelations } from './activity-relations';

export const professorResultsInclude = {
  student: {
    select: { id: true, name: true, email: true, gradeGroup: true, grade: true, highSchoolYear: true },
  },
  activity: { include: activityRelations },
} satisfies Prisma.SubmissionInclude;

type ProfessorResult = Prisma.SubmissionGetPayload<{ include: typeof professorResultsInclude }>;
type Question = ProfessorResult['activity']['questions'][number];
type Cell = string | number | null | undefined;

const gradeLabels: Record<Grade | HighSchoolGrade, string> = {
  PRIMEIRO_ANO: '1º ano', SEGUNDO_ANO: '2º ano', TERCEIRO_ANO: '3º ano',
  QUARTO_ANO: '4º ano', QUINTO_ANO: '5º ano', SEXTO_ANO: '6º ano',
  SETIMO_ANO: '7º ano', OITAVO_ANO: '8º ano', NONO_ANO: '9º ano',
  PRIMEIRO: '1º ano do Ensino Médio', SEGUNDO: '2º ano do Ensino Médio', TERCEIRO: '3º ano do Ensino Médio',
};

const headers = [
  'Atividade', 'ID da atividade', 'ID da entrega', 'Aluno', 'E-mail', 'Tipo de acesso',
  'Ano escolar', 'Entregue em (UTC)', 'Situação da entrega', 'Pontuação', 'Feedback',
  'Tipo de item', 'Item', 'Enunciado ou palavra', 'Resposta do aluno', 'Gabarito', 'Resultado do item',
];

function csvRow(cells: Cell[]): string {
  return cells.map((cell) => {
    let value = String(cell ?? '');
    if (typeof cell === 'string' && /^[\s\u200B-\u200D]*[=+\-@\t\r\n＝＋－＠]/u.test(value)) {
      value = "'" + value;
    }
    return `"${value.replace(/"/g, '""')}"`;
  }).join(';');
}

function describeContent(text: string, image?: string | null, audio?: string | null): string {
  return [text, image && `Imagem: ${image}`, audio && `Áudio: ${audio}`].filter(Boolean).join(' | ');
}

function describeOptions(question: Question, options: number[]): string {
  return options.map((index) => {
    if (index < 0 || index >= question.options.length) return `Seleção inválida (${index + 1})`;
    const content = describeContent(question.options[index], question.optionImageUrls[index], question.optionAudioUrls[index]);
    return `${index + 1}. ${content}`;
  }).join(' / ');
}

export function createResultsCsv(results: ProfessorResult[]): string {
  const rows = [csvRow(headers)];
  for (const result of results) {
    const { activity, student } = result;
    const year = result.guestGrade ?? activity.highSchoolYear ?? activity.grade ??
      student?.highSchoolYear ?? student?.grade;
    const common: Cell[] = [
      activity.title, activity.id, result.id, student?.name ?? result.guestName,
      student?.email, student ? 'Com conta' : 'Sem conta', year && gradeLabels[year],
      result.createdAt.toISOString(), result.status === 'CORRECTED' ? 'Corrigida' : 'Aguardando correção',
      result.score, result.feedback,
    ];

    if (activity.type === ActivityType.WORD_SEARCH && activity.wordSearch?.words.length) {
      const found = new Set(result.foundWords);
      for (const [index, word] of activity.wordSearch.words.entries()) {
        rows.push(csvRow([
          ...common, 'Caça-palavras', index + 1, word, found.has(word) ? word : 'Não encontrada', word,
          found.has(word) ? 'Acertou' : 'Errou',
        ]));
      }
    } else if (activity.questions.length) {
      for (const [index, question] of activity.questions.entries()) {
        const saved = Array.isArray(result.selectedOptions) ? result.selectedOptions[index] : null;
        const legacy = result.answers[index];
        const selected = Array.isArray(saved)
          ? saved.filter((option): option is number => typeof option === 'number' && Number.isInteger(option))
          : legacy === undefined ? [] : [legacy];
        const correct = getCorrectOptions(question);
        rows.push(csvRow([
          ...common, question.multipleSelection ? 'Seleção múltipla' : 'Escolha única', index + 1,
          describeContent(question.statement, question.imageUrl, question.audioUrl),
          describeOptions(question, selected) || 'Sem resposta', describeOptions(question, correct),
          selected.length ? matchesCorrectOptions(selected, correct) ? 'Acertou' : 'Errou' : 'Sem resposta',
        ]));
      }
    } else {
      rows.push(csvRow([...common, 'Atividade', '', '', '', '', 'Sem itens para comparar']));
    }
  }

  return '\uFEFF' + rows.join('\r\n') + '\r\n';
}
