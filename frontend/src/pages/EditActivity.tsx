import { useState } from "react";
import { api, getErrorMessage } from "../api";
import { ActivityMediaEditor } from "../components/Media";
import QuestionEditor from "../components/QuestionEditor";
import { createDraftQuestion, toQuestionPayload } from "../questionDrafts";
import type { Activity, ActivityMedia } from "../types";

type Props = {
  activity: Activity | null;
  onBack: () => void;
};

export default function EditActivity({
  activity,
  onBack,
}: Props) {
  const [title, setTitle] = useState(
    activity?.title || ""
  );

  const [description, setDescription] = useState(
    activity?.description || ""
  );

  const [media, setMedia] = useState<ActivityMedia[]>(
    activity?.media || []
  );

  const [originalQuestions] = useState(() => activity?.questions?.map(createDraftQuestion) ?? []);
  const [questions, setQuestions] = useState(originalQuestions);
  const [pending, setPending] = useState(0);
  const [saving, setSaving] = useState(false);
  const canEditQuestions = activity?.type === "MULTIPLE_CHOICE" && activity.status === "DRAFT";

  const save = async (publish = false) => {
    if (!activity || saving || pending) return;
    setSaving(true);
    try {
      await api.put(`/activities/${activity.id}`, {
        title,
        description,
        ...(canEditQuestions && questions !== originalQuestions && { questions: toQuestionPayload(questions) }),
        media: media.map(({ type, url, caption, mimeType }) => ({
          type, url, caption: caption || undefined, mimeType: mimeType || undefined,
        })),
      });
      if (publish) await api.post(`/activities/${activity.id}/publish`);
      alert(publish ? "Atividade publicada" : "Atividade atualizada");
      onBack();
    } catch (error) {
      alert(getErrorMessage(error, publish ? "Erro ao publicar atividade" : "Erro ao atualizar atividade"));
    } finally {
      setSaving(false);
    }
  };

  if (!activity) {
    return (
      <div className="p-8 text-white">
        Nenhuma atividade selecionada.
      </div>
    );
  }

  return (
    <div className="p-8 text-white min-h-screen">

      <button
        onClick={onBack}
        className="mb-6 bg-gray-700 px-4 py-2 rounded"
      >
        Voltar
      </button>

      <h1 className="page-title mb-8">
        Editar Atividade
      </h1>

      <div className="space-y-4">

        <div>
          <label className="block mb-2">
            Título
          </label>

          <input
            className="w-full p-3 rounded text-black"
            value={title}
            onChange={(e) =>
              setTitle(e.target.value)
            }
          />
        </div>

        <div>
          <label className="block mb-2">
            Descrição
          </label>

          <textarea
            className="w-full p-3 rounded text-black"
            rows={6}
            value={description}
            onChange={(e) =>
              setDescription(e.target.value)
            }
          />
        </div>

        <div className="bg-black/30 rounded-xl p-4">
          <ActivityMediaEditor value={media} onChange={setMedia} />
        </div>


        {canEditQuestions && (
          <QuestionEditor questions={questions} setQuestions={setQuestions} onPendingChange={(delta) => setPending((count) => count + delta)} />
        )}

        <div className="flex gap-3">

          <button
            disabled={saving || pending > 0}
            onClick={() => void save()}
            className="bg-blue-600 hover:bg-blue-700 px-5 py-3 rounded"
          >
            Salvar
          </button>

          {activity.status === "DRAFT" && <button
            disabled={saving || pending > 0}
            onClick={() => void save(true)}
            className="bg-green-600 hover:bg-green-700 px-5 py-3 rounded"
          >
            Publicar
          </button>}

        </div>

      </div>
    </div>
  );
}
