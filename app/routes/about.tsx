import { Link } from "react-router";

import type { Route } from "./+types/about";
import { cloudflareContext } from "../context";

export function meta() {
  return [
    { title: "About Chaos Coordinator" },
    { name: "description", content: "How Chaos Coordinator turns relevant school email into reviewable family calendar actions." },
  ];
}

export function loader({ context }: Route.LoaderArgs) {
  return { appName: context.get(cloudflareContext).env.APP_NAME };
}

export default function About({ loaderData }: Route.ComponentProps) {
  return (
    <main className="legal-page about-page">
      <div className="legal-topbar"><Link className="brand" to="/"><span className="brand-mark">F</span><strong>{loaderData.appName}</strong></Link><Link className="button primary" to="/">Open workspace</Link></div>
      <section className="about-hero"><p className="eyebrow">Less inbox work. More certainty.</p><h1>School email, turned into a calm family plan.</h1><p>Chaos Coordinator watches for messages from senders you approve, extracts dates and family actions, and lets you review every uncertain detail before it reaches Google Calendar.</p></section>
      <section className="public-feature-grid">
        <article><span>01</span><h2>You choose the senders</h2><p>Allow exact email addresses or school domains. Gmail labels and broad inbox processing are not required.</p></article>
        <article><span>02</span><h2>The assistant proposes</h2><p>Relevant message content is analyzed to identify events, deadlines, school closures, and items to bring.</p></article>
        <article><span>03</span><h2>You stay in control</h2><p>Review, edit, approve, or reject proposed actions. Approved events can then be added to a calendar you own.</p></article>
      </section>
      <section className="google-data-note"><h2>How Google data is used</h2><p>Gmail access is read-only and used to retrieve messages after Gmail sends a new-message notification. Messages are checked against your sender rules and relevant content is used only to create family organization suggestions. Calendar access is used to create or update approved events on calendars you own. Google user data is not sold or used for advertising.</p></section>
      <footer className="legal-footer"><span>© 2026 {loaderData.appName}</span><nav><Link to="/privacy">Privacy Policy</Link><Link to="/terms">Terms of Service</Link></nav></footer>
    </main>
  );
}
