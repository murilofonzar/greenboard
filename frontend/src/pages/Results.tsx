import { useEffect, useState } from "react";
import { api, getErrorMessage } from "../api";
import Card from "../components/Card";
import LoadingSpinner from "../components/LoadingSpinner";
import type { Activity, GuestStudent, Submission } from "../types";

type StudentResult = Omit<Submission, "score" | "feedback" | "correctedAt"> & {
  activity: Pick<Activity, "title" | "description"> & {
    type?: Activity["type"];
    _count?: { questions: number };
  };
  score: number | null;
  feedback: string | null;
  correctedAt: string | null;
};

export default function Results({ guestStudent, guestReceipts }: {
  guestStudent: GuestStudent | null;
  guestReceipts: string[];
}) {
  const [results, setResults] = useState<StudentResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const fetchResults = async () => {
      try {
        let rows: StudentResult[] = [];
        if (guestStudent) {
          for (let index = 0; index < guestReceipts.length; index += 100) {
            const { data } = await api.post<StudentResult[]>("/activities/results/guest",
              { ...guestStudent, receipts: guestReceipts.slice(index, index + 100) }, { signal: controller.signal });
            rows.push(...data);
          }
        } else {
          const { data } = await api.get<StudentResult[]>("/activities/results/student", { signal: controller.signal });
          rows = data;
        }
        if (!controller.signal.aborted) {
          setResults(rows);
          setError(null);
        }
      } catch (err) {
        if (!controller.signal.aborted) setError(getErrorMessage(err, "Erro ao carregar resultados"));
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    void fetchResults();
    return () => controller.abort();
  }, [guestReceipts, guestStudent]);

  if (loading) return <LoadingSpinner />;

  const pendingResults = results.filter((r) => r.status === "PENDING");
  const correctedResults = results.filter((r) => r.status === "CORRECTED");

  const getStatusBadge = (status: string) => {
    if (status === "PENDING") {
      return (
        <span className="px-3 py-1 bg-yellow-600 rounded-full text-sm font-semibold">
          Aguardando correção
        </span>
      );
    }
    return (
      <span className="px-3 py-1 bg-green-600 rounded-full text-sm font-semibold">
        Corrigida
      </span>
    );
  };

  const getScorePercentage = (score: number, maxScore: number = 100) => {
    const percentage = (score / maxScore) * 100;
    if (percentage >= 80) return "text-green-400";
    if (percentage >= 60) return "text-yellow-400";
    return "text-red-400";
  };

  return (
    <div className="p-8 text-white">
      <h1 className="page-title mb-8">Meus resultados</h1>

      {error && (
        <div className="bg-red-600 p-4 rounded-lg mb-6">
          Erro: {error}
        </div>
      )}

      {results.length === 0 ? (
        <Card>
          <p className="text-center text-gray-400 py-8">
            {guestStudent ? "Você ainda não tem resultados nesta sessão." : "Você ainda não respondeu nenhuma atividade."}
          </p>
        </Card>
      ) : (
        <>
          {/* Resultados Corrigidos */}
          {correctedResults.length > 0 && (
            <div className="mb-8">
              <h2 className="text-2xl font-bold mb-4 text-green-400">
                Atividades Corrigidas ({correctedResults.length})
              </h2>
              <div className="space-y-4">
                {correctedResults.map((result) => (
                  <Card key={result.id}>
                    <div className="flex justify-between items-start mb-3">
                      <div>
                        <h3 className="text-xl font-bold">{result.activity.title}</h3>
                        <p className="text-gray-400 text-sm">
                          {result.activity.description}
                        </p>
                      </div>
                      {getStatusBadge(result.status)}
                    </div>

                    <div className="border-t border-gray-600 pt-4 mt-4">
                      <div className="grid grid-cols-2 gap-4 mb-4">
                        <div>
                          <p className="text-gray-400 text-sm">Nota</p>
                          <p className={`text-2xl font-bold ${result.score === null ? "" : getScorePercentage(result.score)}`}>
                            {result.score === null ? "—" : `${result.score}%`}
                          </p>
                        </div>
                        <div>
                          <p className="text-gray-400 text-sm">Data de Correção</p>
                          <p className="text-sm">
                            {result.correctedAt ? new Date(result.correctedAt).toLocaleDateString("pt-BR") : "—"}
                          </p>
                        </div>
                      </div>

                      {result.feedback && (
                        <div className="bg-gray-800 p-4 rounded mt-4">
                          <p className="text-gray-400 text-sm font-semibold mb-2">
                            Feedback do Professor:
                          </p>
                          <p className="text-white">{result.feedback}</p>
                        </div>
                      )}
                    </div>
                  </Card>
                ))}
              </div>
            </div>
          )}

          {/* Resultados Pendentes */}
          {pendingResults.length > 0 && (
            <div>
              <h2 className="text-2xl font-bold mb-4 text-yellow-400">
                Atividades Aguardando Correção ({pendingResults.length})
              </h2>
              <div className="space-y-4">
                {pendingResults.map((result) => (
                  <Card key={result.id}>
                    <div className="flex justify-between items-start">
                      <div>
                        <h3 className="text-xl font-bold">{result.activity.title}</h3>
                        <p className="text-gray-400 text-sm">
                          {result.activity.description}
                        </p>
                        {guestStudent && result.score !== null && (
                          <p className="mt-2">
                            Resultado automático: {result.activity.type === "MULTIPLE_CHOICE"
                              ? `${result.score} de ${result.activity._count?.questions ?? "—"}`
                              : `${result.score}%`}
                          </p>
                        )}
                      </div>
                      {getStatusBadge(result.status)}
                    </div>
                  </Card>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
