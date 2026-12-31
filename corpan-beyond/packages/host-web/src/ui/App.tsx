/** The shell: header, tab navigation, and one real route per screen. */
import { Navigate, NavLink, Route, Routes } from "react-router";
import { AppShell } from "@house";
import { languageLabel } from "../app/content.js";
import { useApp } from "./store.js";
import { ProfileScreen } from "./screens/Profile.jsx";
import { OnboardingScreen } from "./screens/Onboarding.jsx";
import { PlacementScreen } from "./screens/Placement.jsx";
import { PlanScreen } from "./screens/Plan.jsx";
import { SessionScreen } from "./screens/Session.jsx";
import { DataScreen } from "./screens/Data.jsx";

function Header() {
  const app = useApp();
  const tabs: Array<{ to: string; label: string; show: boolean }> = [
    { to: "/plan", label: "Plan", show: app.plan !== undefined },
    { to: "/session", label: "Session", show: app.session !== undefined },
    { to: "/data", label: "Data", show: true },
  ];
  return (
    <header className="top">
      <div className="titles">
        <h1>Corpán Beyond</h1>
        <span className="sub">
          {app.profile
            ? `${languageLabel(app.profile.native)} → English`
            : "evidence-graded personalization"}
        </span>
      </div>
      <nav className="tabs" aria-label="Screens">
        {tabs
          .filter((t) => t.show)
          .map((t) => (
            <NavLink key={t.to} to={t.to}>
              {t.label}
            </NavLink>
          ))}
      </nav>
    </header>
  );
}

export function App() {
  const app = useApp();
  return (
    <AppShell
      top={<Header />}
      label="Corpán Beyond"
      classes={{ main: "shell-main", scroll: "shell-scroll" }}
    >
      <Routes>
        <Route
          path="/"
          element={app.profile ? <Navigate to="/plan" replace /> : <ProfileScreen />}
        />
        <Route
          path="/onboarding"
          element={app.profile ? <OnboardingScreen /> : <Navigate to="/" replace />}
        />
        <Route
          path="/placement"
          element={app.placement ? <PlacementScreen /> : <Navigate to="/plan" replace />}
        />
        <Route
          path="/plan"
          element={app.plan ? <PlanScreen /> : <Navigate to="/" replace />}
        />
        <Route
          path="/session"
          element={app.session ? <SessionScreen /> : <Navigate to="/plan" replace />}
        />
        <Route path="/data" element={<DataScreen />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>
  );
}
