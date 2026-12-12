import type { Route } from "./+types/terms";
import { cloudflareContext } from "../context";
import { LegalPage } from "./privacy";

export function meta() {
  return [{ title: "Terms of Service · Chaos Coordinator" }];
}

export function loader({ context }: Route.LoaderArgs) {
  const env = context.get(cloudflareContext).env;
  return { appName: env.APP_NAME, contactEmail: env.PRIVACY_CONTACT_EMAIL ?? null };
}

export default function Terms({ loaderData }: Route.ComponentProps) {
  return (
    <LegalPage title="Terms of Service" appName={loaderData.appName}>
      <p className="legal-updated">Effective October 18, 2026</p>
      <p>These Terms govern your use of {loaderData.appName}. By connecting an account or using the service, you agree to these Terms.</p>

      <h2>Purpose of the service</h2>
      <p>{loaderData.appName} is a family organization tool. It can review messages from senders you select, propose calendar events and tasks, and create or update Google Calendar events after approval. The service is not a school, emergency service, or professional adviser.</p>

      <h2>Your responsibilities</h2>
      <p>You are responsible for the accounts and information you connect, for ensuring you have authority to process that information, for keeping access to the service secure, and for reviewing proposed actions before relying on them. You may not use the service unlawfully, to access another person’s account without permission, or to interfere with the service.</p>

      <h2>Google services and permissions</h2>
      <p>You may authorize read-only access to Gmail and event access to Google calendars you own. You can revoke access at any time through the service or your Google Account. Google services are governed by Google’s own terms and policies.</p>

      <h2>AI-generated results</h2>
      <p>Proposed dates, tasks, summaries, and event details may be generated using artificial intelligence. AI output can be incomplete or incorrect. You are responsible for checking important dates, instructions, and event details against the original message.</p>

      <h2>Availability and changes</h2>
      <p>We may change, suspend, or discontinue features and may update these Terms as the service evolves. We do not guarantee uninterrupted or error-free operation.</p>

      <h2>Disclaimer</h2>
      <p>To the extent permitted by law, the service is provided “as is” and “as available,” without warranties of accuracy, reliability, fitness for a particular purpose, or non-infringement.</p>

      <h2>Limitation of liability</h2>
      <p>To the extent permitted by law, we are not liable for indirect, incidental, special, consequential, or punitive damages, or for losses caused by missed, incorrect, or duplicate messages, reminders, deadlines, or calendar events.</p>

      <h2>Ending use</h2>
      <p>You may stop using the service and disconnect Google services at any time. We may restrict access when reasonably necessary to protect the service, users, or others, or to comply with law.</p>

      <h2>Privacy</h2>
      <p>Our <a href="/privacy">Privacy Policy</a> explains how information is accessed, used, stored, and shared.</p>

      <h2>Contact</h2>
      {loaderData.contactEmail ? <p>Questions about these Terms may be sent to <a href={`mailto:${loaderData.contactEmail}`}>{loaderData.contactEmail}</a>.</p> : <p className="legal-config-warning">A contact email must be configured before these Terms are published for OAuth verification.</p>}
    </LegalPage>
  );
}
