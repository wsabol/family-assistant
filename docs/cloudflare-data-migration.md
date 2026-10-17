# SQLite to D1 migration

The local SQLite application remains authoritative until the Cloudflare cutover. The migration is intentionally one-way and can be rehearsed against local D1 without changing the source database.

## Local rehearsal

Apply the consolidated schema:

```bash
npm run d1:migrate:local
```

Export the existing history to a gitignored directory:

```bash
npm run d1:export -- --database ./data/family-assistant.db --output ./.d1-exports/history.sql
```

Import it into local D1:

```bash
npx wrangler d1 execute family-assistant --local --file ./.d1-exports/history.sql
```

The target must be empty. The export contains private email content and must not be committed or shared.

## Remote D1 setup

Create the database only when the Cloudflare account is ready:

```bash
npx wrangler d1 create family-assistant
```

Add the returned `database_id` to the existing `DB` entry in `wrangler.jsonc`, then apply the schema and import the reviewed export:

```bash
npx wrangler d1 migrations apply family-assistant --remote
npx wrangler d1 execute family-assistant --remote --file ./.d1-exports/history.sql
```

Do not stop the local pipeline until the remote row counts and application reads have been verified. A final cutover should pause local ingestion, export once more to a new filename, import into a fresh empty D1 database, verify, and only then switch Gmail delivery.
