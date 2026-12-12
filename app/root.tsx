import type { ReactNode } from "react";
import {
  isRouteErrorResponse,
  Links,
  Meta,
  NavLink,
  Outlet,
  Scripts,
  ScrollRestoration,
  useLocation,
} from "react-router";

import type { Route } from "./+types/root";
import { cloudflareContext } from "./context";
import { AccountSession } from "./components/account-session";
import {
  CalendarIcon,
  HealthIcon,
  HomeIcon,
  ReviewIcon,
  SettingsIcon,
} from "./components/icons";
import "./styles.css";

export const links: Route.LinksFunction = () => [
  { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
];

export function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <Meta />
        <Links />
      </head>
      <body>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export function loader({ context }: Route.LoaderArgs) {
  const { env, family } = context.get(cloudflareContext);
  return {
    appName: env.APP_NAME,
    subject: family?.subject,
    firebaseConfig: { apiKey: env.FIREBASE_API_KEY, authDomain: env.FIREBASE_AUTH_DOMAIN, projectId: env.FIREBASE_PROJECT_ID },
  };
}

const navigation = [
  { to: "/", label: "Overview", icon: HomeIcon, end: true },
  { to: "/review", label: "Review", icon: ReviewIcon },
  { to: "/calendar", label: "Calendar", icon: CalendarIcon },
  { to: "/health", label: "Health", icon: HealthIcon },
  { to: "/settings", label: "Settings", icon: SettingsIcon },
];

export default function App({ loaderData }: Route.ComponentProps) {
  const location = useLocation();
  if (["/about", "/privacy", "/terms", "/login"].includes(location.pathname)) return <Outlet />;
  return (
    <div className="workspace-shell">
      <aside className="sidebar">
        <a className="brand" href="/" aria-label={`${loaderData.appName} home`}>
          <span className="brand-mark" aria-hidden="true">F</span>
          <span className="brand-copy">
            <strong>Family</strong>
            <small>Assistant</small>
          </span>
        </a>
        <nav className="primary-nav" aria-label="Main navigation">
          {navigation.map(({ to, label, icon: NavIcon, end }) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => isActive ? "nav-link active" : "nav-link"}>
              <NavIcon />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <nav className="sidebar-legal" aria-label="Legal information"><NavLink to="/about">About</NavLink><NavLink to="/privacy">Privacy</NavLink><NavLink to="/terms">Terms</NavLink></nav>
        <div className="sidebar-foot">
          <span className="connection-dot" />
          <div><strong>Cloud workspace</strong><small>Data workspace ready</small></div>
        </div>
      </aside>
      <div className="workspace-main">
        {loaderData.subject && <AccountSession config={loaderData.firebaseConfig} subject={loaderData.subject} />}
        <header className="mobile-header">
          <a className="brand" href="/"><span className="brand-mark">F</span><strong>Chaos Coordinator</strong></a>
        </header>
        <Outlet />
      </div>
    </div>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  const title = notFound ? "Page not found" : "Something went wrong";
  const detail = isRouteErrorResponse(error)
    ? error.statusText
    : import.meta.env.DEV && error instanceof Error
      ? error.message
      : "Please try again.";

  return (
    <main className="error-page">
      <p className="eyebrow">Chaos Coordinator</p>
      <h1>{title}</h1>
      <p>{detail}</p>
      <a className="button primary" href="/">
        Return home
      </a>
    </main>
  );
}
