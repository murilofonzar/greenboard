import GreenboardBrand from "./GreenboardBrand";
import { useState } from "react";
import { getAuth } from "../auth";
import { GRADE_LABELS, HIGH_SCHOOL_LABELS } from "../schoolYears";
import type { Grade, GuestStudent } from "../types";

interface SidebarProps {
  page: string;
  setPage: (page: string) => void;
  logout: () => void;
  guestStudent?: GuestStudent | null;
}

export default function Sidebar({ page, setPage, logout, guestStudent }: SidebarProps) {
  const [expanded, setExpanded] = useState(false);
  const user = getAuth()?.user;
  const isProfessor = user?.role === "PROFESSOR";
  const name = guestStudent?.name ?? user?.name;
  const initials = name?.trim().split(/\s+/).slice(0, 2).map((part) => [...part][0]).join("").toLocaleUpperCase("pt-BR");
  const grade = guestStudent
    ? GRADE_LABELS[guestStudent.grade as Grade]
    : user?.grade ? GRADE_LABELS[user.grade] : user?.highSchoolYear ? HIGH_SCHOOL_LABELS[user.highSchoolYear] : null;
  const role = guestStudent ? "Aluno sem conta" : isProfessor ? "Professor" : "Aluno";
  const links = [{ id: "activities", label: "Atividades" }];

  if (isProfessor) {
    links.push(
      { id: "create", label: "Múltipla escolha" },
      { id: "createWordSearch", label: "Caça-palavras" },
      { id: "submissions", label: "Respostas" },
    );
  } else {
    links.push({ id: "results", label: "Resultados" });
  }

  return (
    <aside className="shrink-0 bg-green-950 text-white shadow-2xl md:flex md:w-56 md:flex-col lg:w-64">
      <header className="flex shrink-0 items-center justify-between gap-2 px-4 py-3 md:p-6">
        <p className="chalk text-2xl md:text-3xl"><GreenboardBrand /></p>
        <div className="flex items-center gap-2 md:hidden">
          <button
            type="button"
            className="rounded-lg px-2 py-2 hover:bg-green-800"
            aria-expanded={expanded}
            aria-controls="greenboard-navigation"
            onClick={() => setExpanded((open) => !open)}
          >
            {expanded ? "Fechar menu" : "Menu"}
          </button>
          <button type="button" onClick={logout} className="rounded-lg px-2 py-2 text-red-300 hover:bg-green-800">
            Sair
          </button>
        </div>
      </header>

      <nav
        id="greenboard-navigation"
        aria-label="Menu principal"
        className={`${expanded ? "block" : "hidden"} max-h-[55dvh] min-h-0 flex-1 space-y-2 overflow-y-auto px-4 pb-4 md:block md:max-h-none md:px-6`}
      >
        {links.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-current={page === id ? "page" : undefined}
            onClick={() => {
              setPage(id);
              setExpanded(false);
            }}
            className={`w-full rounded-xl p-3 text-left transition hover:bg-green-800 ${page === id ? "bg-green-800 font-semibold" : ""}`}
          >
            {label}
          </button>
        ))}
      </nav>

      <footer className={`${expanded ? "block" : "hidden"} shrink-0 border-t border-green-800 p-3 md:block md:p-4`}>
        {name && (
          <section aria-label="Perfil" className="flex items-start gap-3 rounded-xl border border-green-700/60 bg-green-900/55 p-3">
            <span aria-hidden="true" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-green-200 text-sm font-bold text-green-950">
              {initials}
            </span>
            <div className="min-w-0">
              <p className="break-words font-semibold leading-snug text-white">{name}</p>
              {user?.email && <p className="mt-1 break-all text-sm leading-snug text-green-100">{user.email}</p>}
              <p className="mt-2 text-xs font-medium text-green-200">
                {role}{grade && ` · ${grade}`}
              </p>
            </div>
          </section>
        )}
        <button type="button" onClick={logout} className="mt-2 hidden w-full rounded-xl p-3 text-left text-red-300 hover:bg-green-800 md:block">
          {guestStudent ? "Sair do modo sem login" : "Sair"}
        </button>
      </footer>
    </aside>
  );
}
