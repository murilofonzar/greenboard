import type { AuthResponse } from "./types";

export const saveAuth = (data: AuthResponse) => {
  localStorage.setItem("auth", JSON.stringify(data));
};

export const getAuth = (): AuthResponse | null => {
  const data = localStorage.getItem("auth");
  return data ? JSON.parse(data) : null;
};
