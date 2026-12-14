import { type RouteConfig, index, route } from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),
  route("login", "routes/login.tsx"),
  route("review", "routes/review.tsx"),
  route("messages/:messageId", "routes/message.tsx"),
  route("calendar", "routes/calendar.tsx"),
  route("tasks", "routes/tasks.tsx"),
  route("announcements", "routes/announcements.tsx"),
  route("announcements/:postId", "routes/announcement.tsx"),
  route("more", "routes/more.tsx"),
  route("settings/children", "routes/children.tsx"),
  route("settings/schools", "routes/schools.tsx"),
  route("sync", "routes/sync.tsx"),
  route("health", "routes/health.tsx"),
  route("settings", "routes/settings.tsx"),
  route("api/locations", "routes/locations.ts"),
  route("about", "routes/about.tsx"),
  route("privacy", "routes/privacy.tsx"),
  route("terms", "routes/terms.tsx"),
  route("auth/google/calendar/start", "routes/auth-google-start.tsx"),
  route("auth/google/calendar/callback", "routes/auth-google-callback.tsx"),
] satisfies RouteConfig;
