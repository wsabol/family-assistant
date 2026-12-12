interface Env {
  APP_NAME: string;
  AI_API_KEY: string;
  AI_MODEL: string;
  DB: D1Database;
  FAMILY_ID: string;
  FIREBASE_PROJECT_ID: string;
  FIREBASE_API_KEY: string;
  FIREBASE_AUTH_DOMAIN: string;
  GOOGLE_CLIENT_ID: string;
  GOOGLE_CLIENT_SECRET: string;
  LEGAL_OPERATOR_NAME?: string;
  PRIVACY_CONTACT_EMAIL?: string;
  TOKEN_ENCRYPTION_KEY: string;
  PARENTSQUARE_INGEST_TOKEN?: string;
}
