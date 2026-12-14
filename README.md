# Chaos Coordinator for ParentSquare

[![CI](https://github.com/wsabol/family-assistant/actions/workflows/ci.yml/badge.svg)](https://github.com/wsabol/family-assistant/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

Chaos Coordinator helps families keep up with school announcements, events, and deadlines from ParentSquare. The web app runs on Cloudflare Workers with React Router and D1.

City search and device location lookup use the [Photon public demo server](https://github.com/komoot/photon#demo-server) with [OpenStreetMap](https://www.openstreetmap.org/copyright) data. For higher traffic, use a dedicated instance. If Photon is unavailable, users can enter a US city and state manually.

The US home-city time zone lookup uses [GeoNames postal data](https://www.geonames.org/postal-codes/) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)) via zipcodes-us. The build converts ZIP coordinates to city and state time zones using @photostructure/tz-lookup.

## Development

Requires Node.js 22 or newer.

```sh
npm ci
cp .dev.vars.example .dev.vars
npm run d1:migrate:local
npm run web:dev
```

Follow [family access setup](docs/family-access.md) to configure sign-in and provision the local workspace. See [D1 setup](docs/cloudflare-data-migration.md) for pilot deployment.

## Project status

The repository contains the Cloudflare app, family access, and a ParentSquare ingestion endpoint. See the [product vision](docs/product-vision.md) and [architecture](docs/architecture.md) for the pilot build order and planned importer, interpretation, dashboard, and MCP features.

## Contributing

Contributions are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md) before opening a pull request.

## License

[MIT](LICENSE) — Copyright (c) 2026 Will Sabol
