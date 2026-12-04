import { useState, useCallback } from "react";
import { api, getErrorMessage } from "../api";

export interface UseApiOptions<T = unknown> {
  onError?: (error: string) => void;
  onSuccess?: (data: T) => void;
}

export function useApi<T = unknown>(options?: UseApiOptions<T>) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const execute = useCallback(
    async (
      method: "get" | "post" | "put" | "delete",
      url: string,
      payload?: unknown
    ) => {
      try {
        setLoading(true);
        setError(null);

        const response = await api.request<T>({ method, url, data: payload });
        const result = response.data;

        setData(result);
        options?.onSuccess?.(result);
        return result;
      } catch (err) {
        const errorMessage = getErrorMessage(
          err,
          err instanceof Error ? err.message : "Erro ao processar requisição",
        );

        setError(errorMessage);
        options?.onError?.(errorMessage);
        throw new Error(errorMessage);
      } finally {
        setLoading(false);
      }
    },
    [options]
  );

  const get = useCallback(
    (url: string) => execute("get", url),
    [execute]
  );

  const post = useCallback(
    (url: string, payload: unknown) => execute("post", url, payload),
    [execute]
  );

  const put = useCallback(
    (url: string, payload: unknown) => execute("put", url, payload),
    [execute]
  );

  const del = useCallback(
    (url: string) => execute("delete", url),
    [execute]
  );

  return {
    data,
    loading,
    error,
    get,
    post,
    put,
    delete: del,
  };
}
