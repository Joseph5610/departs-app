# 🚉 departs.app

Real-time public transport for Czech and Slovak cities: live departures, vehicles on a map and service alerts, in an installable PWA.

[![Live App](https://img.shields.io/badge/Live-departs.app-emerald.svg?style=for-the-badge)](https://departs.app)
[![Docs](https://img.shields.io/badge/Docs-docs.departs.app-purple.svg?style=for-the-badge)](https://docs.departs.app)
[![License](https://img.shields.io/badge/License-MIT-blue.svg?style=for-the-badge)](LICENSE)

## 📚 Documentation

Full documentation: **[docs.departs.app](https://docs.departs.app)**

- [Overview](./docs/index.md): networks, features, architecture and the list of guides.
- [Local development](./docs/local-development.md): run the app on your machine.
- [Production deployment](./docs/deployment.md): set up the app on Cloudflare, step by step.
- [Remote MCP server](./docs/mcp-server.md): connect AI assistants to live transit data.

## 🚀 Quick start

```bash
git clone https://github.com/Joseph5610/departs-app.git
cd departs-app
npm install
cp .dev.vars.example .dev.vars   # add your Golemio API key
npm run dev                      # http://localhost:8788
```

See [Local development](./docs/local-development.md) for details.

## 📄 License

The code is under the [MIT License](LICENSE). The transit data keeps its sources' own terms, listed in [Data sources and licences](./docs/data-sources.md).
