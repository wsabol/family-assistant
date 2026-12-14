import { createContext } from "react-router";
import type { FamilySession } from "../src/cloudflare/auth";
import type { HomeLocation } from "../src/db/d1/settings";

export const cloudflareContext = createContext<{
  env: Env;
  ctx: ExecutionContext;
  family?: FamilySession;
  detectedLocation?: HomeLocation;
}>();
