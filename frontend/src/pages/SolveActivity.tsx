import { useState } from "react";
import { api, getErrorMessage } from "../api";
import { MediaGallery } from "../components/Media";
import WordSearch from "../components/WordSearch";
import QuestionContent from "../components/QuestionContent";
import { getOptionContent } from "../questionDrafts";
import { ActivityType } from "../types";
import type { Activity, GuestStudent } from "../types";

interface SolveActivityProps {
  activity: Activity;
  guestStudent?: GuestStudent | null;
  onGuestReceipt: (receipt: string) => void;
  onBack?: () => void;
}

export default function SolveActivity({
  activity,
  guestStudent,
  onGuestReceipt,
  onBack,
}: SolveActivityProps) {
  const [answers, setAnswers] = useState<Record<number, number[]>>({});
  const [submitting, setSubmitting] = useState(false);
  const [foundWords, setFoundWords] = useState<string[]>([]);
  const [finished, setFinished] = useState(false);
  const questions = activity.questions ?? [];

  const select = (qIndex: number, option: number, multiple: boolean) => {
    setAnswers((previous) => {
      const selected = previous[qIndex] ?? [];
      const next = !multiple ? [option] : selected.includes(option)
        ? selected.filter((value) => value !== option)
        : [...selected, option];
      return { ...previous, [qIndex]: next };
    });
  };

  const submit = async (words = foundWords) => {
    if (submitting) return;
    if (
      activity.type === ActivityType.MULTIPLE_CHOICE &&
      questions.some((_question, i) => !answers[i]?.length)
    ) {
      alert("Responda todas as questões");
      return;
    }

    setSubmitting(true);
    try {
      const response = activity.type === ActivityType.WORD_SEARCH
        ? { foundWords: words }
        : { selectedOptions: questions.map((_, index) => answers[index]) };
      const { data } = await api.post<{ receipt?: string }>(
        guestStudent
          ? `/activities/${activity.id}/guest-submit`
          : `/activities/${activity.id}/submit`,
        guestStudent ? { ...response, ...guestStudent } : response,
      );
      if (guestStudent && data.receipt) {
        onGuestReceipt(data.receipt);
      }
    } catch (error) {
      alert(getErrorMessage(error, "Erro ao enviar atividade"));
      return;
    } finally {
      setSubmitting(false);
    }

    alert("Atividade enviada!");
    setFinished(true);
  };

  if (finished) {
    return (
      <div className="p-4 text-white sm:p-10">
        <h1 className="page-title">
          Atividade enviada com sucesso!
        </h1>
        <p className="mt-3 text-sm text-green-100">Acompanhe a entrega no menu <strong>Resultados</strong>.</p>
        {onBack && (
          <button
            onClick={onBack}
            className="mt-6 bg-green-600 hover:bg-green-500 px-6 py-3 rounded-2xl"
          >
            Voltar às atividades
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto p-3 text-white sm:p-8">
      <div className="bg-black/40 rounded-3xl p-4 sm:p-8">
        <h1 className="page-title mb-2">
          {activity.title}
        </h1>

        <p className="text-gray-300 mb-8">
          {activity.description}
        </p>

        <MediaGallery media={activity.media} />

        {activity.type === ActivityType.WORD_SEARCH ? (
          <WordSearch
            grid={activity.wordSearch?.grid ?? []}
            words={activity.wordSearch?.words ?? []}
            onSubmit={(words) => {
              setFoundWords(words);
              void submit(words);
            }}
          />
        ) : (
          <>
            <div className="space-y-8">
              {questions.map((question, index) => (
                <fieldset key={question.id} className="min-w-0 space-y-3 rounded-2xl bg-white/10 p-4 sm:p-6">
                  <legend className="rounded-lg bg-green-950 px-2 text-lg">Questão {index + 1}</legend>
                  <QuestionContent text={question.statement} imageUrl={question.imageUrl ?? ""}
                    audioUrl={question.audioUrl ?? ""} label={`Enunciado da questão ${index + 1}`} />
                  <p className="text-sm text-gray-200">
                    {question.multipleSelection ? "Marque todas as alternativas corretas." : "Marque uma alternativa."}
                  </p>
                  {question.options.map((text, option) => {
                    const optionId = `${question.id}-${option}`;
                    const content = getOptionContent(question, option);
                    return (
                      <div key={optionId} className="grid grid-cols-[auto_minmax(0,1fr)] gap-3 rounded-xl bg-black/20 p-3">
                        <input
                          id={optionId}
                          type={question.multipleSelection ? "checkbox" : "radio"}
                          name={question.id}
                          className="mt-1 size-5 accent-green-500"
                          disabled={submitting}
                          checked={answers[index]?.includes(option) ?? false}
                          onChange={() => select(index, option, Boolean(question.multipleSelection))}
                        />
                        <div className="min-w-0 space-y-2">
                          <label htmlFor={optionId} className="block cursor-pointer whitespace-pre-wrap break-words">
                            {text || `Alternativa ${option + 1}`}
                          </label>
                          <QuestionContent {...content} text="" label={`Alternativa ${option + 1}`} />
                        </div>
                      </div>
                    );
                  })}
                </fieldset>
              ))}
            </div>

            <button
              onClick={() => void submit()}
              disabled={submitting}
              className="mt-8 bg-green-600 hover:bg-green-500 px-6 py-3 rounded-2xl"
            >
              {submitting ? "Enviando…" : "Enviar atividade"}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
