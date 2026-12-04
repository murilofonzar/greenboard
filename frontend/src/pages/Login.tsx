import GreenboardBrand from "../components/GreenboardBrand";
import { useState } from "react";
import type { FormEvent } from "react";
import { api, getErrorMessage, setAuthToken } from "../api";
import { saveAuth } from "../auth";
import Button from "../components/Button";
import { FUNDAMENTAL_GRADES, GRADE_LABELS } from "../schoolYears";
import type { AuthResponse, GuestStudent } from "../types";

interface LoginProps {
  onLogin: () => void;
  onGuest: (student: GuestStudent) => void;
  goRegister: () => void;
}

export default function Login({ onLogin, onGuest, goRegister }: LoginProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [guestName, setGuestName] = useState("");
  const [guestGradeGroup, setGuestGradeGroup] = useState<GuestStudent["gradeGroup"]>("ANOS_INICIAIS");
  const [guestGrade, setGuestGrade] = useState("PRIMEIRO_ANO");
  const [showGuestForm, setShowGuestForm] = useState(false);

  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;

    setSubmitting(true);
    setLoginError(null);
    try {
      const { data } = await api.post<AuthResponse>("/auth/login", { email, password });
      saveAuth(data);
      setAuthToken(data.access_token);
      onLogin();
    } catch (error) {
      setLoginError(getErrorMessage(error, "Não foi possível entrar. Tente novamente."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleGuestEntry = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = guestName.trim();
    if (!name) {
      alert("Informe seu nome");
      return;
    }
    onGuest({ name, gradeGroup: guestGradeGroup, grade: guestGrade });
  };

  return (
    <div className="flex items-center justify-center min-h-screen px-4">
      <div className="bg-black/70 backdrop-blur-md p-8 rounded-2xl shadow-xl w-full max-w-md">
        
        <h1 className="chalk text-4xl text-center mb-6">
          <GreenboardBrand />
        </h1>

        {showGuestForm ? (
          <form onSubmit={handleGuestEntry}>
            <h2 className="text-white text-lg font-semibold mb-3">
              Entrar sem conta
            </h2>
            <input
              className="w-full mb-3 p-3 rounded bg-white/90"
              aria-label="Nome do aluno"
              placeholder="Nome do aluno"
              required
              value={guestName}
              maxLength={100}
              onChange={(e) => setGuestName(e.target.value)}
            />
            <label className="block text-sm text-white">
              <span className="mb-2 block">Etapa do Ensino Fundamental</span>
              <select
                aria-label="Etapa do Ensino Fundamental"
                className="mb-3 w-full rounded bg-white/90 p-3 text-black"
                value={guestGradeGroup}
                onChange={(event) => {
                  const group = event.target.value as GuestStudent["gradeGroup"];
                  setGuestGradeGroup(group);
                  setGuestGrade(FUNDAMENTAL_GRADES[group][0]);
                }}
              >
                <option value="ANOS_INICIAIS">Anos iniciais</option>
                <option value="ANOS_FINAIS">Anos finais</option>
              </select>
            </label>
            <label className="block text-sm text-white">
              <span className="mb-2 block">Ano escolar</span>
              <select
                aria-label="Ano escolar"
                className="mb-3 w-full rounded bg-white/90 p-3 text-black"
                value={guestGrade}
                onChange={(event) => setGuestGrade(event.target.value)}
              >
                {FUNDAMENTAL_GRADES[guestGradeGroup].map((grade) => (
                  <option key={grade} value={grade}>{GRADE_LABELS[grade]}</option>
                ))}
              </select>
            </label>
            <Button type="submit">Continuar sem login</Button>
            <div className="mt-4 text-center">
              <button
                type="button"
                onClick={() => setShowGuestForm(false)}
                className="text-white underline text-sm"
              >
                Voltar ao login
              </button>
            </div>
          </form>
        ) : (
          <>
            <form onSubmit={handleLogin}>
              <input
                className="w-full mb-3 p-3 rounded bg-white/90"
                type="email"
                autoComplete="username"
                aria-label="Email"
                placeholder="Email"
                value={email}
                required
                onChange={(e) => setEmail(e.target.value)}
              />

              <input
                className="w-full mb-4 p-3 rounded bg-white/90"
                type="password"
                autoComplete="current-password"
                aria-label="Senha"
                placeholder="Senha"
                value={password}
                required
                onChange={(e) => setPassword(e.target.value)}
              />

              {loginError && <p role="alert" className="mb-3 text-red-200">{loginError}</p>}
              <Button type="submit" disabled={submitting}>
                {submitting ? "Entrando…" : "Entrar"}
              </Button>
            </form>
            <div className="mt-4 space-y-3 text-center">
              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  setPassword("");
                  setLoginError(null);
                  setShowGuestForm(true);
                }}
                className="block w-full text-white underline text-sm"
              >
                Entrar sem login (aluno sem conta)
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={goRegister}
                className="block w-full text-white underline text-sm"
              >
                Não tem conta? Registrar
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
