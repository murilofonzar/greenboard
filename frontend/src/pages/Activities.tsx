import { useEffect, useState } from "react";
import { api, getErrorMessage } from "../api";
import Card from "../components/Card";
import SolveActivity from "./SolveActivity";
import { getAuth } from "../auth";
import type { Activity, GuestStudent } from "../types";

interface ActivitiesProps {
  setPage: (page: string) => void;
  setSelectedActivity: (activity: Activity) => void;
  guestStudent: GuestStudent | null;
  onGuestReceipt: (receipt: string) => void;
}

export default function Activities({
  setPage,
  setSelectedActivity,
  guestStudent,
  onGuestReceipt,
}: ActivitiesProps) {
  const auth = getAuth();

  const isProfessor =
    auth?.user?.role === "PROFESSOR";

  const [activities, setActivities] =
    useState<Activity[]>([]);

  const [selected, setSelected] =
    useState<Activity | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const request = guestStudent
      ? api.get<Activity[]>("/activities/guest", { params: guestStudent, signal: controller.signal })
      : api.get<Activity[]>("/activities", { signal: controller.signal });

    void request.then(({ data }) => {
      if (controller.signal.aborted) return;
      setActivities(data);
      setError(null);
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) {
        setError(getErrorMessage(error, "Erro ao carregar atividades"));
      }
    });

    return () => controller.abort();
  }, [guestStudent, revision]);

  // Apenas alunos podem abrir a tela de resposta
  if (selected && !isProfessor) {
    return (
      <SolveActivity
        activity={selected}
        guestStudent={guestStudent}
        onGuestReceipt={onGuestReceipt}
        onBack={() => {
          setSelected(null);
          setRevision((value) => value + 1);
        }}
      />
    );
  }

  return (
    <div className="p-8 text-white min-h-screen">

      <h1 className="page-title mb-8">
        Atividades
      </h1>

      {error && <p role="alert" className="mb-4 text-red-200">{error}</p>}

      {activities.length === 0 && !error ? (
        <p>
          Nenhuma atividade encontrada.
        </p>
      ) : (
        <div className="grid gap-6">

          {activities.map((activity) => (
            <Card key={activity.id}>

              <div className="flex items-start justify-between">

                <div>
                  <h2 className="text-2xl font-bold mb-2">
                    {activity.title}
                  </h2>

                  <p className="text-gray-200">
                    {activity.description}
                  </p>

                  {isProfessor && activity.status && (
                    <div className="mt-2">
                      <span
                        className={`text-sm px-2 py-1 rounded ${activity.status === "PUBLISHED"
                            ? "bg-green-700"
                            : "bg-yellow-700"
                          }`}
                      >
                        {activity.status === "PUBLISHED"
                          ? "Publicada"
                          : "Rascunho"}
                      </span>
                    </div>
                  )}
                </div>

                {isProfessor ? (
                  <div className="flex gap-2">

                    <button
                      className="bg-blue-600 hover:bg-blue-700 px-4 py-2 rounded"
                      onClick={() => {
                        setSelectedActivity(
                          activity
                        );

                        setPage(
                          "editActivity"
                        );
                      }}
                    >
                      Editar
                    </button>

                    {activity.status !==
                      "PUBLISHED" && (
                        <button
                          className="bg-green-600 hover:bg-green-700 px-4 py-2 rounded"
                          onClick={async () => {
                            try {
                              await api.post(
                                `/activities/${activity.id}/publish`
                              );

                              alert(
                                "Atividade publicada!"
                              );

                              setRevision((value) => value + 1);
                            } catch {
                              alert(
                                "Erro ao publicar atividade"
                              );
                            }
                          }}
                        >
                          Publicar
                        </button>
                      )}

                  </div>
                ) : (
                  <button
                    className="bg-green-600 hover:bg-green-700 px-4 py-2 rounded"
                    onClick={() =>
                      setSelected(activity)
                    }
                  >
                    Responder
                  </button>
                )}

              </div>

            </Card>
          ))}

        </div>
      )}

    </div>
  );
}
