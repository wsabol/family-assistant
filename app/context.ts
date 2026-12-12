import { createContext } from "react-router";
import type { FamilySession } from "../src/cloudflare/auth";

export const cloudflareContext = createContext<{
  env: Env;
  ctx: ExecutionContext;
  family?: FamilySession;
}>();
