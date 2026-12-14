import { useEffect, useRef } from "react";
import { Form, Link, redirect, useFetcher } from "react-router";

import type { Route } from "./+types/announcement";
import { ContextLabels, SourceLink } from "../components/school-ui";
import { getRepositories } from "../lib/db.server";
import { formatSchoolDate } from "../lib/school-format";

export function meta() {
  return [{ title: "Announcement · Chaos Coordinator" }];
}

function safeReturnTo(value: string | null): string {
  return value?.startsWith("/") && !value.startsWith("//") && !/[\\\r\n]/.test(value)
    ? value
    : "/announcements";
}

export async function loader({ context, params, request }: Route.LoaderArgs) {
  const { parentSquare, settings } = getRepositories(context);
  const [item, location] = await Promise.all([
    parentSquare.getAnnouncement(params.postId),
    settings.getLocation(),
  ]);
  if (!item) throw new Response("Announcement not found", { status: 404 });
  return { item, returnTo: safeReturnTo(new URL(request.url).searchParams.get("from")), timeZone: location.timezone };
}

export async function action({ context, params, request }: Route.ActionArgs) {
  const formData = await request.formData();
  const intent = formData.get("intent");
  if (intent !== "mark-read" && intent !== "mark-unread") throw new Response("Invalid announcement action", { status: 400 });
  await getRepositories(context).parentSquare.setAnnouncementRead(params.postId, intent === "mark-read");
  return intent === "mark-unread" ? redirect(safeReturnTo(formData.get("returnTo") as string | null)) : { ok: true };
}

export default function AnnouncementDetail({ loaderData }: Route.ComponentProps) {
  const fetcher = useFetcher();
  const opened = useRef(false);
  useEffect(() => {
    if (!loaderData.item.readAt && !opened.current) {
      opened.current = true;
      void fetcher.submit({ intent: "mark-read" }, { method: "post" });
    }
  }, [fetcher, loaderData.item.readAt]);
  const item = loaderData.item;
  return <main className="page school-page announcement-detail-page">
    <Link className="back-link" to={loaderData.returnTo}>← Back</Link>
    <article className="announcement-detail panel">
      <header>
        <div className="announcement-detail-meta">
          <time dateTime={item.publishedAt ?? undefined}>{item.publishedAt ? formatSchoolDate(item.publishedAt, loaderData.timeZone, { weekday: "long", month: "long", day: "numeric", year: "numeric" }) : "Publication date unavailable"}</time>
          {item.author && <span>{item.author}</span>}
        </div>
        <h1>{item.title}</h1>
        <p className="announcement-summary">{item.summary}</p>
        <ContextLabels context={item.context} />
      </header>
      <div className="announcement-body">{item.body.split(/\n{2,}/).map((paragraph, index) => <p key={index}>{paragraph}</p>)}</div>
      {!!item.images.length && <div className="announcement-images">{item.images.map((image, index) => <figure key={`${image.sourceUrl}-${index}`}>
        <img src={image.sourceUrl} alt={image.text || "Image from ParentSquare announcement"} />
        {image.text && <figcaption>{image.text}</figcaption>}
      </figure>)}</div>}
      <footer>
        <SourceLink href={item.sourceUrl} />
        <Form method="post"><input type="hidden" name="returnTo" value={loaderData.returnTo} /><button className="button secondary" name="intent" value="mark-unread">Mark unread</button></Form>
      </footer>
    </article>
  </main>;
}
