import { type RouteConfig, index, route } from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),
  route("login", "routes/login.tsx"),
  route("review", "routes/review.tsx"),
  route("messages/:messageId", "routes/message.tsx"),
  route("calendar", "routes/calendar.tsx"),
  route("health", "routes/health.tsx"),
  route("settings", "routes/settings.tsx"),
  route("about", "routes/about.tsx"),
  route("privacy", "routes/privacy.tsx"),
  route("terms", "routes/terms.tsx"),
  route("auth/google/:service/start", "routes/auth-google-start.tsx"),
  route("auth/google/:service/callback", "routes/auth-google-callback.tsx"),
] satisfies RouteConfig;
