import { useEffect, useState } from "react";
import { api, getErrorMessage } from "../api";
import LoadingSpinner from "../components/LoadingSpinner";
import QuestionContent from "../components/QuestionContent";
import { getOptionContent } from "../questionDrafts";
import { GRADE_LABELS, HIGH_SCHOOL_LABELS } from "../schoolYears";
import type { Activity, Grade, HighSchoolGrade, Submission } from "../types";

interface ProfessorSubmission {
  id: string;
  activity: Pick<Activity, "title" | "questions" | "type">;
  student?: { id: string; name: string; grade: Grade | null; highSchoolYear: HighSchoolGrade | null } | null;
  guestName?: string | null;
  guestGrade?: Grade | null;
  createdAt: string;
  status: Submission["status"];
  score: number | null;
  feedback: string | null;
  answers: number[];
  selectedOptions?: number[][] | null;
  foundWords?: string[] | null;
}

const UNKNOWN_YEAR = "Ano não informado";
const YEAR_ORDER = [...Object.values(GRADE_LABELS), ...Object.values(HIGH_SCHOOL_LABELS), UNKNOWN_YEAR];
const NAME_ORDER = new Intl.Collator("pt-BR", { sensitivity: "base" });
const PAGE_SIZE = 100;
const SUBMISSION_DATE = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short", timeStyle: "short",
});

function groupResults(results: ProfessorSubmission[]) {
  const years = new Map<string, Map<string, { name: string; visitor: boolean; submissions: ProfessorSubmission[] }>>();

  for (const result of results) {
    const grade = result.student?.grade ?? result.guestGrade;
    const highSchoolYear = result.student?.highSchoolYear;
    const year = highSchoolYear ? HIGH_SCHOOL_LABELS[highSchoolYear] : grade ? GRADE_LABELS[grade] ?? UNKNOWN_YEAR : UNKNOWN_YEAR;
    const name = (result.student?.name ?? result.guestName ?? "Aluno sem identificação").normalize("NFC").trim().replace(/\s+/g, " ");
    const studentKey = result.student?.id ?? `guest:${name.trim().toLocaleLowerCase("pt-BR")}`;

    let students = years.get(year);
    if (!students) {
      students = new Map();
      years.set(year, students);
    }

    const student = students.get(studentKey);
    if (student) student.submissions.push(result);
    else students.set(studentKey, { name, visitor: Boolean(result.guestName && !result.student), submissions: [result] });
  }

  return YEAR_ORDER.flatMap((year) => {
    const students = years.get(year);
    if (!students) return [];
    return [{
      year,
      students: [...students.entries()].sort(([, left], [, right]) => NAME_ORDER.compare(left.name, right.name)),
    }];
  });
}

export default function ProfessorResults() {
  const [results, setResults] = useState<ProfessorSubmission[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  async function exportResults() {
    setExporting(true);
    setExportError(null);
    try {
      const { data } = await api.get<Blob>("/activities/results/professor/export", {
        responseType: "blob",
        timeout: 120000,
      });
      const url = URL.createObjectURL(data);
      const link = document.createElement("a");
      link.href = url;
      link.download = "greenboard-respostas.csv";
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      setExportError(getErrorMessage(error, "Erro ao exportar respostas"));
    } finally {
      setExporting(false);
    }
  }
  useEffect(() => {
    const controller = new AbortController();

    async function loadResults() {
      const submissions = new Map<string, ProfessorSubmission>();
      let skip = 0;
      let batch: ProfessorSubmission[];

      do {
        const { data } = await api.get<ProfessorSubmission[]>("/activities/results/professor", {
          params: { skip, take: PAGE_SIZE },
          signal: controller.signal,
        });
        batch = data;
        for (const item of batch) submissions.set(item.id, item);
        skip += batch.length;
      } while (batch.length === PAGE_SIZE);

      if (!controller.signal.aborted) setResults([...submissions.values()]);
    }

    void loadResults().catch((error: unknown) => {
      if (!controller.signal.aborted) setError(getErrorMessage(error, "Erro ao carregar respostas"));
    });
    return () => controller.abort();
  }, []);

  return (
    <section className="mx-auto max-w-5xl p-4 text-white sm:p-8">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="page-title">Respostas dos alunos</h1>
        <button type="button" onClick={() => void exportResults()} disabled={exporting}
          className="rounded-xl bg-green-700 px-4 py-2 font-semibold hover:bg-green-600 disabled:opacity-60">
          {exporting ? "Exportando…" : "Exportar CSV"}
        </button>
      </header>
      {exportError && <p role="alert" className="mb-4 rounded-xl bg-red-950 p-4">{exportError}</p>}
      {error && <p role="alert" className="rounded-xl bg-red-950 p-4">{error}</p>}
      {!error && !results && <LoadingSpinner />}
      {results?.length === 0 && <p className="rounded-xl bg-black/60 p-4">Nenhuma resposta recebida.</p>}

      <div className="space-y-3">
        {results && groupResults(results).map(({ year, students }) => (
          <details key={year} className="rounded-xl bg-black/70">
            <summary className="cursor-pointer px-4 py-3 font-semibold">{year}</summary>
            <div className="space-y-2 px-4 pb-4">
              {students.map(([key, { name, visitor, submissions }]) => (
                <details key={key} className="rounded-lg bg-white/10">
                  <summary className="cursor-pointer break-words px-4 py-3">
                    {name}{visitor && <span className="ml-2 rounded-full bg-green-950 px-2 py-1 text-xs text-green-200">Sem conta</span>}
                    <span className="text-sm text-gray-300"> · {submissions.length} {submissions.length === 1 ? "entrega" : "entregas"}</span>
                  </summary>
                  <div className="space-y-4 px-4 pb-4">
                    {submissions.map((result) => (
                      <article key={result.id} className="break-words rounded-lg bg-black/40 p-4">
                        <header className="mb-3">
                          <h2 className="text-lg font-semibold">{result.activity.title}</h2>
                          <p className="mt-1 text-sm text-gray-300">
                            Entregue em <time dateTime={result.createdAt}>{SUBMISSION_DATE.format(new Date(result.createdAt))}</time>
                            {" · "}{result.status === "CORRECTED" ? "Corrigida" : "Aguardando correção"}
                          </p>
                          {result.score !== null && (
                            <p className="mt-1 text-sm text-green-200">
                              {result.status === "CORRECTED" || result.activity.type === "WORD_SEARCH"
                                ? `Nota: ${result.score}%`
                                : `Acertos: ${result.score} de ${result.activity.questions?.length ?? 0}`}
                            </p>
                          )}
                          {result.feedback && <p className="mt-1 text-sm text-gray-200">Feedback: {result.feedback}</p>}
                        </header>
                        {(result.activity.questions ?? []).map((question, index) => {
                          const correct = question.correctOptions?.length ? question.correctOptions : [question.answer];
                          const marked = result.selectedOptions?.[index] ?? [result.answers[index]];
                          return (
                            <section key={question.id} className="mb-3 space-y-2 border-t border-white/15 pt-3">
                              <h3 className="font-semibold">Questão {index + 1}</h3>
                              <QuestionContent text={question.statement} imageUrl={question.imageUrl ?? ""}
                                audioUrl={question.audioUrl ?? ""} label={`Enunciado da questão ${index + 1}`} />
                              <div className="grid gap-3 sm:grid-cols-2">
                                {[{ label: "Gabarito", choices: correct }, { label: "Aluno marcou", choices: marked }].map(({ label, choices }) => (
                                  <div key={label} className="space-y-2 rounded-lg bg-white/5 p-3 [&_img]:max-h-28">
                                    <p className="font-medium">{label}</p>
                                    {choices.map((option, choiceIndex) => option === undefined || !question.options[option] &&
                                      !question.optionImageUrls?.[option] && !question.optionAudioUrls?.[option] ? (
                                      <p key={choiceIndex}>—</p>
                                    ) : (
                                      <QuestionContent key={option} {...getOptionContent(question, option)}
                                        label={`Alternativa ${option + 1}`} />
                                    ))}
                                  </div>
                                ))}
                              </div>
                            </section>
                          );
                        })}
                        {!result.activity.questions?.length && (
                          <p>Palavras encontradas: {result.foundWords?.join(", ") || "Nenhuma"}</p>
                        )}

                      </article>
                    ))}
                  </div>
                </details>
              ))}
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}
