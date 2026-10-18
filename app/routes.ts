import { type RouteConfig, index, route } from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),
  route("review", "routes/review.tsx"),
  route("messages/:messageId", "routes/message.tsx"),
  route("calendar", "routes/calendar.tsx"),
  route("health", "routes/health.tsx"),
  route("settings", "routes/settings.tsx"),
] satisfies RouteConfig;
