import { Link } from "react-router";

import type { Route } from "./+types/about";
import { cloudflareContext } from "../context";

export function meta() {
  return [
    { title: "About Chaos Coordinator" },
    { name: "description", content: "How Chaos Coordinator helps parents keep up with events and deadlines from ParentSquare." },
  ];
}

export function loader({ context }: Route.LoaderArgs) {
  return { appName: context.get(cloudflareContext).env.APP_NAME };
}

export default function About({ loaderData }: Route.ComponentProps) {
  return (
    <main className="legal-page about-page">
      <div className="legal-topbar"><Link className="brand" to="/"><span className="brand-mark" aria-hidden="true">C</span><strong>{loaderData.appName}</strong></Link><Link className="button primary" to="/">Open workspace</Link></div>
      <section className="about-hero"><p className="eyebrow">Less inbox work. More certainty.</p><h1>Keep up with school events and deadlines.</h1><p>Chaos Coordinator is a pilot for organizing ParentSquare announcements, school dates, and tasks.</p></section>
      <section className="public-feature-grid">
        <article><span>01</span><h2>Import school updates</h2><p>ParentSquare is the source for school posts and events.</p></article>
        <article><span>02</span><h2>The assistant proposes</h2><p>Relevant message content is analyzed to identify events, deadlines, school closures, and items to bring.</p></article>
        <article><span>03</span><h2>You stay in control</h2><p>Review, edit, approve, or reject proposed actions. Approved events can then be added to a calendar you own.</p></article>
      </section>
      <section className="google-data-note"><h2>How Google data is used</h2><p>Google sign-in identifies the parent who can access the family workspace. Calendar access is used to create or update approved events on calendars you own. Google user data is not sold or used for advertising.</p></section>
      <footer className="legal-footer"><span>© 2026 {loaderData.appName}</span><nav><Link to="/privacy">Privacy Policy</Link><Link to="/terms">Terms of Service</Link></nav></footer>
    </main>
  );
}
