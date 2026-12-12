# D1 setup for the ParentSquare pilot

Start the pilot's school records with a fresh ParentSquare import. Existing SQLite exports contain historical mail-sourced records and are outside the ParentSquare ingestion path. Keep historical data private and separate from the pilot.

## Prepare the database

1. Apply the existing D1 schema locally with `npm run d1:migrate:local`. This includes the existing ParentSquare ingestion schema.
2. Rehearse [family database provisioning](family-access.md) and the importer endpoint against the intended local database. Verify that repeated imports produce stable records and edited posts update the imported copy.
3. Configure the intended remote D1 binding and apply the reviewed migrations with `npx wrangler d1 migrations apply family-assistant --remote`.
4. Provision the remote ownership row and verify a test import and dashboard read before enabling scheduled work or external deliveries.

If reusing an existing deployment, preserve the family ownership row, Calendar links, and credentials that are still needed. Back up the database before schema changes. Check that the ParentSquare dashboard and interpretation job read only the new source records.
