import { Link } from "react-router";

import type { Route } from "./+types/review";
import { ArrowIcon, ReviewIcon } from "../components/icons";
import { getRepositories } from "../lib/db.server";
import { actionLabel, confidenceTone, formatDate } from "../lib/format";

export function meta() {
  return [{ title: "Review queue · Chaos Coordinator" }];
}

export async function loader({ context }: Route.LoaderArgs) {
  const { actions, settings } = getRepositories(context);
  const config = await settings.getFamilyConfig();
  return {
    actions: await actions.listAwaitingReviewSorted(config ?? undefined),
    threshold: config?.reviewHints?.lowConfidenceThreshold ?? 0.8,
    timeZone: config?.timezone ?? "UTC",
  };
}

export default function Review({ loaderData }: Route.ComponentProps) {
  return (
    <main className="page">
      <header className="page-header">
        <div>
          <p className="eyebrow">Decision queue</p>
          <h1>Review</h1>
          <p className="page-intro">Lowest-confidence items appear first, so uncertain details get your attention early.</p>
        </div>
        <span className="count-badge">{loaderData.actions.length} waiting</span>
      </header>

      <section className="panel review-panel">
        {loaderData.actions.length ? (
          <div className="review-list">
            {loaderData.actions.map((action) => {
              const flagged = action.actionType === "needs_review" || Boolean(action.ambiguityReason);
              return (
                <Link className="review-row" to={`/messages/${action.messageId}`} key={action.id}>
                  <span className="review-icon"><ReviewIcon /></span>
                  <span className="review-copy">
                    <span className="review-title-line">
                      <strong>{action.title}</strong>
                      <span className="type-chip">{actionLabel(action.actionType)}</span>
                    </span>
                    <small>
                      {action.childName || "Whole family"}
                      {action.startAt ? ` · ${formatDate(action.startAt, loaderData.timeZone)}` : " · Date needs review"}
                    </small>
                    {action.ambiguityReason && <span className="ambiguity-note">{action.ambiguityReason}</span>}
                  </span>
                  <span className={`confidence-score ${flagged ? "warning" : confidenceTone(action.confidence, loaderData.threshold)}`}>
                    <strong>{Math.round(action.confidence * 100)}</strong><small>% confidence</small>
                  </span>
                  <ArrowIcon className="row-arrow" />
                </Link>
              );
            })}
          </div>
        ) : (
          <div className="empty-state spacious">
            <span className="empty-icon"><ReviewIcon /></span>
            <strong>Nothing needs review</strong>
            <p>New proposed actions will be sorted here when they need a decision.</p>
            <Link className="button secondary" to="/">Return to overview</Link>
          </div>
        )}
      </section>
    </main>
  );
}
