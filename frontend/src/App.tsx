import { useCallback, useEffect, useState } from "react";

import Login from "./pages/Login";
import Activities from "./pages/Activities";
import Home from "./pages/Home";
import Register from "./pages/Register";
import Sidebar from "./components/Sidebar";
import CreateActivity from "./pages/CreateActivity";
import Results from "./pages/Results";
import ProfessorResults from "./pages/ProfessorResults";
import EditActivity from "./pages/EditActivity";
import CreateWordSearch from "./pages/CreateWordSearch";

import { getAuth } from "./auth";
import { clearAuthToken } from "./api";
import type { Activity, GuestStudent } from "./types";

type GuestSession = { student: GuestStudent; receipts: string[] };
const GUEST_SESSION_KEY = "greenboard-guest-session";
const EMPTY_RECEIPTS: string[] = [];

function readGuestSession(): GuestSession | null {
  try {
    const value = sessionStorage.getItem(GUEST_SESSION_KEY);
    return value ? JSON.parse(value) : null;
  } catch {
    return null;
  }
}

export default function App() {
  const [logged, setLogged] = useState(() => Boolean(getAuth()));
  const [guestSession, setGuestSession] = useState(() => logged ? null : readGuestSession());
  const [page, setPage] = useState(logged || guestSession ? "activities" : "home");
  const guestStudent = guestSession?.student ?? null;
  const guestReceipts = guestSession?.receipts ?? EMPTY_RECEIPTS;

  useEffect(() => {
    if (guestSession) sessionStorage.setItem(GUEST_SESSION_KEY, JSON.stringify(guestSession));
    else sessionStorage.removeItem(GUEST_SESSION_KEY);
  }, [guestSession]);

  const addGuestReceipt = (receipt: string) => {
    setGuestSession((session) => {
      if (!session || session.receipts.includes(receipt)) return session;
      return { ...session, receipts: [...session.receipts, receipt] };
    });
  };

  const [selectedActivity, setSelectedActivity] =
    useState<Activity | null>(null);

  const openLogin = useCallback(() => setPage("login"), []);

  const logout = () => {
    localStorage.removeItem("auth");
    clearAuthToken();

    setLogged(false);
    setGuestSession(null);
    setPage("home");
    setSelectedActivity(null);
  };

  // HOME
  if (page === "home") {
    return (
      <Home
        onStart={openLogin}
      />
    );
  }

  // LOGIN / REGISTER
  if (!logged) {
    if (page === "login") {
      return (
        <Login
          onLogin={() => {
            setGuestSession(null);
            setLogged(true);
            setPage("activities");
          }}
          onGuest={(student) => {
            setGuestSession({ student, receipts: [] });
            setPage("activities");
          }}
          goRegister={() => setPage("register")}
        />
      );
    }

    if (page === "register") {
      return (
        <Register
          goLogin={() => setPage("login")}
        />
      );
    }
  }

  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden md:flex-row">
      <Sidebar
        page={page}
        setPage={setPage}
        logout={logout}
        guestStudent={guestStudent}
      />

      <main className="min-h-0 min-w-0 flex-1 overflow-y-auto">

        {page === "activities" && (
          <Activities
            setPage={setPage}
            setSelectedActivity={setSelectedActivity}
            guestStudent={guestStudent}
            onGuestReceipt={addGuestReceipt}
          />
        )}

        {page === "create" && (
          <CreateActivity
            onBack={() => setPage("activities")}
          />
        )}

        {page === "createWordSearch" && (
          <CreateWordSearch
            onBack={() => setPage("activities")}
            onSuccess={() => setPage("activities")}
          />
        )}

        {page === "results" && (
          <Results guestStudent={guestStudent} guestReceipts={guestReceipts} />
        )}

        {page === "submissions" && (
          <ProfessorResults />
        )}

        {page === "editActivity" && (
          <EditActivity
            activity={selectedActivity}
            onBack={() => setPage("activities")}
          />
        )}

      </main>
    </div>
  );
}
