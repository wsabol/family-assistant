import type { Route } from "./+types/home";
import { cloudflareContext } from "../context";

export function meta() {
  return [
    { title: "Family Assistant" },
    {
      name: "description",
      content: "Review school emails and proposed family calendar actions.",
    },
  ];
}

export function loader({ context }: Route.LoaderArgs) {
  return { appName: context.get(cloudflareContext).env.APP_NAME };
}

const stages = [
  {
    name: "Inbox",
    description: "School email history and app-managed sender filters.",
  },
  {
    name: "Review",
    description: "Approve, edit, reject, or reprocess proposed actions.",
  },
  {
    name: "Calendar",
    description: "Track approved events and their Google Calendar links.",
  },
];

export default function Home({ loaderData }: Route.ComponentProps) {
  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label={`${loaderData.appName} home`}>
          <span className="brand-mark" aria-hidden="true">
            FA
          </span>
          <span>{loaderData.appName}</span>
        </a>
        <span className="status-pill">
          <span className="status-dot" aria-hidden="true" />
          Cloud migration foundation
        </span>
      </header>

      <main>
        <section className="hero">
          <div>
            <p className="eyebrow">A calmer family inbox</p>
            <h1>School logistics, ready for review.</h1>
            <p className="hero-copy">
              The new Cloudflare application shell is running. Historical data,
              Gmail ingestion, and review actions will be connected in the next
              migration milestones.
            </p>
          </div>
          <aside className="migration-card" aria-label="Migration status">
            <span className="card-label">Current milestone</span>
            <strong>01 · Foundation</strong>
            <p>React Router SSR and the Workers runtime are configured.</p>
          </aside>
        </section>

        <section className="section-heading">
          <div>
            <p className="eyebrow">Workspace</p>
            <h2>The workflow taking shape</h2>
          </div>
          <p>These sections become active as their data services move to D1.</p>
        </section>

        <section className="stage-grid" aria-label="Planned application areas">
          {stages.map((stage, index) => (
            <article className="stage-card" key={stage.name}>
              <span className="stage-number">0{index + 1}</span>
              <h3>{stage.name}</h3>
              <p>{stage.description}</p>
              <span className="coming-soon">Coming in migration</span>
            </article>
          ))}
        </section>
      </main>
    </div>
  );
}
