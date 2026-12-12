# Security Policy

## Supported versions

Chaos Coordinator is pre-1.0 software. Security fixes are applied on the `main` branch. There are no long-term release branches yet.

## Reporting a vulnerability

**Please do not open a public GitHub issue for security vulnerabilities.**

Email **wsabol39@gmail.com** with:

- A description of the issue and potential impact
- Steps to reproduce, if applicable
- Any suggested fix or mitigation

You should receive a response within a few business days. If the report is accepted, we will coordinate on a fix and disclosure timeline before any public announcement.

## Security model

The web app uses Cloudflare Workers and D1. Private requests require verified Firebase sign-in and access to the provisioned family workspace. The ParentSquare ingestion endpoint uses a separate importer token. Keep Worker secrets, OAuth encryption keys, family records, and local `.dev.vars` out of version control.

See [family access](docs/family-access.md) and [pilot scheduling](docs/scheduling.md) for the authentication boundaries.

## Dependency updates

Report dependency vulnerabilities through the email above or via a private GitHub security advisory if you have access. Routine dependency updates are welcome as pull requests with passing tests.
