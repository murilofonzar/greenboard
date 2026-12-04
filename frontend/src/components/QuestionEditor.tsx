import { useState } from "react";
import type { ClipboardEvent, Dispatch, SetStateAction } from "react";
import { getErrorMessage, uploadMedia } from "../api";
import {
  createDraftOption,
  createDraftQuestion,
} from "../questionDrafts";
import type { DraftQuestion, QuestionContentValue } from "../questionDrafts";
import { QuestionMediaEditor } from "./Media";

const inputClass = "w-full rounded-lg bg-white p-3 text-slate-950";
const actionClass = "rounded-lg border border-white/25 px-3 py-2 text-sm hover:bg-white/10";

function imageLink(value: string) {
  try {
    const url = new URL(value);
    return (url.protocol === "http:" || url.protocol === "https:") && !url.username && !url.password
      ? url.href : null;
  } catch {
    return null;
  }
}

function ContentEditor({
  value,
  label,
  onChange,
  onPendingChange,
}: {
  value: QuestionContentValue;
  label: string;
  onChange: (changes: Partial<QuestionContentValue>) => void;
  onPendingChange: (delta: number) => void;
}) {
  const [link, setLink] = useState("");
  const [error, setError] = useState("");
  const [pasting, setPasting] = useState(false);

  const pasteImage = async (event: ClipboardEvent<HTMLTextAreaElement>) => {
    const file = Array.from(event.clipboardData.files).find((item) => item.type.startsWith("image/")) ??
      Array.from(event.clipboardData.items).find((item) => item.type.startsWith("image/"))?.getAsFile();
    if (!file) {
      const html = event.clipboardData.getData("text/html");
      const text = event.clipboardData.getData("text/plain").trim();
      if (!html) return;
      const template = document.createElement("template");
      template.innerHTML = html;
      const src = template.content.querySelector("img")?.getAttribute("src");
      const url = src && imageLink(src);
      if (url && (!text || text === src)) {
        event.preventDefault();
        setError("");
        onChange({ imageUrl: url });
      }
      return;
    }

    event.preventDefault();
    if (pasting) return;
    if (file.size > 10 * 1024 * 1024) {
      setError("A imagem deve ter até 10 MB.");
      return;
    }

    setError("");
    setPasting(true);
    onPendingChange(1);
    try {
      const media = await uploadMedia(file);
      onChange({ imageUrl: media.url });
    } catch (error) {
      setError(getErrorMessage(error, "Erro ao enviar a imagem colada"));
    } finally {
      onPendingChange(-1);
      setPasting(false);
    }
  };

  function addLink() {
    const url = imageLink(link.trim());
    if (!url) {
      setError("Informe um link de imagem que comece com http:// ou https://.");
      return;
    }

    setError("");
    onChange({ imageUrl: url });
    setLink("");
  }

  return (
    <div className="min-w-0 space-y-2 [&_img]:max-h-32">
      <label className="block space-y-1">
        <span className="text-sm font-medium">{label}</span>
        <textarea
          aria-label={label}
          className={inputClass}
          rows={2}
          placeholder="Digite o texto ou cole uma imagem"
          value={value.text}
          onChange={(event) => onChange({ text: event.target.value })}
          onPaste={(event) => void pasteImage(event)}
        />
      </label>
      {pasting && <p role="status" className="text-sm">Enviando imagem colada…</p>}
      <QuestionMediaEditor
        imageUrl={value.imageUrl}
        audioUrl={value.audioUrl}
        onChange={(field, mediaUrl) => onChange({ [field]: mediaUrl ?? "" })}
        onPendingChange={onPendingChange}
      />
      <details>
        <summary className="w-fit cursor-pointer text-sm text-green-200">Imagem por link</summary>
        <div className="mt-2 flex flex-wrap gap-2">
          <input
            aria-label={`Link da imagem — ${label}`}
            className={`${inputClass} min-w-0 flex-1`}
            type="url"
            placeholder="https://exemplo.com/imagem.png"
            value={link}
            onChange={(event) => setLink(event.target.value)}
          />
          <button type="button" className={actionClass} onClick={addLink}>Usar link</button>
        </div>
      </details>
      {error && <p role="alert" className="text-sm text-red-200">{error}</p>}
    </div>
  );
}

export default function QuestionEditor({
  questions,
  setQuestions,
  onPendingChange,
}: {
  questions: DraftQuestion[];
  setQuestions: Dispatch<SetStateAction<DraftQuestion[]>>;
  onPendingChange: (delta: number) => void;
}) {
  const update = (id: number, transform: (question: DraftQuestion) => DraftQuestion) => {
    setQuestions((previous) => previous.map((question) => question.id === id ? transform(question) : question));
  };

  return (
    <section className="space-y-4" aria-label="Editor de questões">
      {questions.map((question, index) => (
        <article key={question.id} className="space-y-4 rounded-2xl border border-green-800 bg-green-950/95 p-4 sm:p-6">
          <header className="flex flex-wrap items-end justify-between gap-3">
            <h2 className="text-xl font-semibold">Questão {index + 1}</h2>
            <label className="space-y-1 text-sm">
              <span className="block">Tipo de resposta</span>
              <select
                aria-label="Tipo de resposta"
                className={inputClass}
                value={question.multipleSelection ? "multi" : "single"}
                onChange={(event) => {
                  const multipleSelection = event.target.value === "multi";
                  update(question.id, (current) => ({
                    ...current,
                    multipleSelection,
                    correctIds: multipleSelection ? current.correctIds : current.correctIds.slice(0, 1),
                  }));
                }}
              >
                <option value="single">Escolha única</option>
                <option value="multi">Seleção múltipla (checkbox)</option>
              </select>
            </label>
          </header>
          <ContentEditor
            label="Enunciado"
            value={question}
            onChange={(changes) => update(question.id, (current) => ({ ...current, ...changes }))}
            onPendingChange={onPendingChange}
          />
          <fieldset className="space-y-3">
            <legend className="mb-2 font-semibold">Alternativas e gabarito</legend>
            {question.options.map((option, optionIndex) => (
              <div key={option.id} className="grid grid-cols-[auto_minmax(0,1fr)] gap-3 rounded-xl bg-white/10 p-3">
                <input
                  aria-label={`Marcar alternativa ${optionIndex + 1} como correta`}
                  className="mt-9 size-5 accent-green-500"
                  type={question.multipleSelection ? "checkbox" : "radio"}
                  name={`correct-${question.id}`}
                  checked={question.correctIds.includes(option.id)}
                  onChange={() => update(question.id, (current) => ({
                    ...current,
                    correctIds: !current.multipleSelection
                      ? [option.id]
                      : current.correctIds.includes(option.id)
                        ? current.correctIds.filter((id) => id !== option.id)
                        : [...current.correctIds, option.id],
                  }))}
                />
                <div className="min-w-0 space-y-2">
                  <ContentEditor
                    label={`Alternativa ${optionIndex + 1}`}
                    value={option}
                    onChange={(changes) => update(question.id, (current) => ({
                      ...current,
                      options: current.options.map((item) => item.id === option.id ? { ...item, ...changes } : item),
                    }))}
                    onPendingChange={onPendingChange}
                  />
                  {question.options.length > 2 && (
                    <button
                      type="button"
                      className="text-sm text-red-200 underline"
                      onClick={() => update(question.id, (current) => ({
                        ...current,
                        options: current.options.filter((item) => item.id !== option.id),
                        correctIds: current.correctIds.filter((id) => id !== option.id),
                      }))}
                    >
                      Remover alternativa {optionIndex + 1}
                    </button>
                  )}
                </div>
              </div>
            ))}
            {question.options.length < 30 && (
              <button type="button" className={actionClass} onClick={() => {
                const option = createDraftOption();
                update(question.id, (current) => ({ ...current, options: [...current.options, option] }));
              }}>
                + Adicionar alternativa
              </button>
            )}
          </fieldset>
          {questions.length > 1 && (
            <button type="button" className="text-sm text-red-200 underline" onClick={() => {
              setQuestions((previous) => previous.filter((item) => item.id !== question.id));
            }}>
              Remover questão {index + 1}
            </button>
          )}
        </article>
      ))}
      <button type="button" className={actionClass} onClick={() => {
        const question = createDraftQuestion();
        setQuestions((previous) => [...previous, question]);
      }}>
        + Adicionar questão
      </button>
    </section>
  );
}
