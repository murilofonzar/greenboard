import { useState } from "react";
import { api, getErrorMessage } from "../api";
import ActivityGradeFields from "../components/ActivityGradeFields";
import { ActivityMediaEditor } from "../components/Media";
import QuestionEditor from "../components/QuestionEditor";
import { createDraftQuestion, toQuestionPayload } from "../questionDrafts";
import { DEFAULT_ACTIVITY_GRADE } from "../schoolYears";
import type { ActivityGrade } from "../schoolYears";
import type { ActivityMedia } from "../types";

export default function CreateActivity({ onBack }: { onBack: () => void }) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [activityGrade, setActivityGrade] = useState<ActivityGrade>(DEFAULT_ACTIVITY_GRADE);
  const [questions, setQuestions] = useState(() => [createDraftQuestion()]);
  const [media, setMedia] = useState<ActivityMedia[]>([]);
  const [pending, setPending] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const inputClass = "mt-1 block w-full rounded-lg bg-white p-3 text-slate-950";

  const save = async () => {
    setError("");
    setSaving(true);
    try {
      await api.post("/activities", {
        title,
        description,
        type: "MULTIPLE_CHOICE",
        ...activityGrade,
        media,
        questions: toQuestionPayload(questions),
      });
      onBack();
    } catch (error) {
      setError(getErrorMessage(error, "Erro ao criar atividade"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-5 p-4 text-white sm:p-8">
      <button type="button" onClick={onBack} className="text-sm text-green-200 hover:underline">← Voltar</button>
      <h1 className="page-title">Criar atividade</h1>
      <section className="space-y-4 rounded-2xl border border-green-800 bg-green-950/95 p-4 sm:p-6">
        <label className="block text-sm font-medium">
          Título da atividade
          <input value={title} className={inputClass} onChange={(event) => setTitle(event.target.value)} />
        </label>
        <label className="block text-sm font-medium">
          Descrição
          <textarea value={description} className={inputClass} rows={3} onChange={(event) => setDescription(event.target.value)} />
        </label>
        <ActivityGradeFields value={activityGrade} onChange={setActivityGrade} />
      </section>

      <details className="rounded-2xl border border-green-800 bg-green-950/95 p-4 sm:p-6">
        <summary className="cursor-pointer font-medium">Mídias gerais da atividade</summary>
        <div className="mt-4"><ActivityMediaEditor value={media} onChange={setMedia} /></div>
      </details>

      <QuestionEditor questions={questions} setQuestions={setQuestions} onPendingChange={(delta) => setPending((count) => count + delta)} />

      {error && <p role="alert" className="rounded-xl bg-red-950 p-3">{error}</p>}
      <button
        type="button"
        onClick={() => void save()}
        disabled={pending > 0 || saving}
        className="rounded-xl bg-green-700 px-5 py-3 font-semibold hover:bg-green-600 disabled:opacity-60"
      >
        {saving ? "Salvando…" : pending ? "Aguardando mídia…" : "Salvar atividade"}
      </button>
    </div>
  );
}
