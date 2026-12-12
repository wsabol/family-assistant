import type { ReactNode } from "react";
import { Link } from "react-router";

import type { Route } from "./+types/privacy";
import { cloudflareContext } from "../context";

export function meta() {
  return [{ title: "Privacy Policy · Chaos Coordinator" }];
}

export function loader({ context }: Route.LoaderArgs) {
  const env = context.get(cloudflareContext).env;
  return {
    appName: env.APP_NAME,
    operatorName: env.LEGAL_OPERATOR_NAME ?? null,
    contactEmail: env.PRIVACY_CONTACT_EMAIL ?? null,
  };
}

export default function Privacy({ loaderData }: Route.ComponentProps) {
  const operator = loaderData.operatorName ?? "the Chaos Coordinator operator";
  return (
    <LegalPage title="Privacy Policy" appName={loaderData.appName}>
      <p className="legal-updated">Effective November 1, 2026</p>
      <p>This Privacy Policy explains how {operator} (“we,” “us,” or “our”) handles information when you use {loaderData.appName}.</p>

      <h2>Information we access and collect</h2>
      <h3>Account sign-in</h3>
      <p>We use Firebase Authentication with Google sign-in to identify the parent accessing a family workspace. We process your Firebase user identifier, verified email address, and authentication tokens, and use secure browser cookies to maintain access. Signing in does not by itself authorize Gmail or Calendar access.</p>
      <h3>Google account and authorization data</h3>
      <p>When you connect Gmail or Google Calendar, we receive OAuth access and refresh tokens, the permissions you approved, and basic connection information. Tokens are encrypted before storage.</p>
      <h3>Gmail data</h3>
      <p>With your authorization, the service receives Gmail new-message notifications and retrieves message metadata and content using read-only access. It uses sender addresses to apply the email and domain rules you configure. For matching messages, it may store the sender, subject, received time, message body, and Gmail message and thread identifiers.</p>
      <h3>Google Calendar data</h3>
      <p>With your authorization, the service creates, reads, or updates events on Google calendars you own. It stores identifiers and links for events created or updated through the service so that actions remain traceable and duplicate events can be avoided.</p>
      <h3>Family settings and review history</h3>
      <p>We store settings you provide, such as family member names, schools, time zone, reminder preferences, sender rules, interpretation guidance, proposed actions, review decisions, and operational history.</p>

      <h2>How information is used</h2>
      <p>Information is used only to operate the family organization features you request: filtering school-related email, extracting possible events and tasks, presenting them for review, creating or updating approved calendar events, preventing duplicates, troubleshooting failures, and protecting the service.</p>

      <h2>AI processing and service providers</h2>
      <p>Relevant email content and the family context needed to interpret it may be sent to OpenAI to generate structured proposed actions. Cloudflare provides application hosting and database infrastructure. Google provides Firebase Authentication, Gmail, Calendar, and OAuth services. These providers process information under their applicable terms and privacy practices. We do not sell Google user data or use it for advertising.</p>

      <h2>Google API Limited Use disclosure</h2>
      <p>{loaderData.appName}’s use and transfer of information received from Google APIs will adhere to the <a href="https://developers.google.com/terms/api-services-user-data-policy" rel="noreferrer">Google API Services User Data Policy</a>, including the Limited Use requirements.</p>

      <h2>Storage, security, and retention</h2>
      <p>Application records are stored in Cloudflare D1. OAuth tokens are encrypted at rest using AES-GCM with a separately managed encryption key. Data is transmitted over HTTPS. No security measure is perfect, but we use reasonable safeguards designed to protect stored information.</p>
      <p>Information is retained while needed to provide the service and maintain its audit history. You may disconnect Google services to revoke and remove stored authorization credentials. You may also request deletion of stored messages, settings, actions, and calendar-link history using the contact information below.</p>

      <h2>Sharing and disclosure</h2>
      <p>We share information only with the processors described above as needed to operate the service, when you direct us to do so, to comply with law, or to protect rights and safety. We do not sell personal information.</p>

      <h2>Children’s privacy</h2>
      <p>The service is intended for parents and guardians and is not directed to children. It may process school-related information that a parent or guardian connects to the service, but it does not knowingly collect information directly from children.</p>

      <h2>Your choices</h2>
      <p>You can control sender filters, review or reject proposed actions, disconnect Google services, revoke access through your Google Account, and request access to or deletion of stored information.</p>

      <h2>Changes to this policy</h2>
      <p>We may update this policy as the service changes. The effective date above will be updated when material revisions are published.</p>

      <h2>Contact</h2>
      {loaderData.contactEmail ? <p>Questions and privacy requests may be sent to <a href={`mailto:${loaderData.contactEmail}`}>{loaderData.contactEmail}</a>.</p> : <p className="legal-config-warning">A privacy contact email must be configured before this policy is submitted for OAuth verification.</p>}
    </LegalPage>
  );
}

function LegalPage({ title, appName, children }: { title: string; appName: string; children: ReactNode }) {
  return <main className="legal-page"><div className="legal-topbar"><Link className="brand" to="/about"><span className="brand-mark">F</span><strong>{appName}</strong></Link><Link className="text-link" to="/about">About the app</Link></div><article className="legal-document"><p className="eyebrow">Legal</p><h1>{title}</h1>{children}</article><footer className="legal-footer"><span>© 2026 {appName}</span><nav><Link to="/privacy">Privacy Policy</Link><Link to="/terms">Terms of Service</Link></nav></footer></main>;
}

export { LegalPage };
