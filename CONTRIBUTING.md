# Contributing to Family Assistant

See the [README](README.md) for local setup and the [architecture guide](docs/architecture.md) for the ParentSquare pilot design.

## Development checks

```sh
npm run web:typecheck
npm run web:build
npm test
```

The tests use synthetic data and require no live ParentSquare, Google, or OpenAI credentials.

## Making changes

- Follow the existing TypeScript and React Router patterns in `app/`, `workers/`, and `src/`.
- Add versioned schema changes to `d1/migrations/` and update the affected D1 repositories.
- Keep household access checks at the browser and ingestion entry points. Preserve source links and the separation between interpretation and external delivery.
- In the pull request, describe what you tested and flag any setup or migration changes.

Use the issue templates for bugs and feature requests. Remove family data and credentials from logs before sharing. Report security concerns privately using [SECURITY.md](SECURITY.md).

This project follows the [Code of Conduct](CODE_OF_CONDUCT.md).
