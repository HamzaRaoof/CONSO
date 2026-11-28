# Conso web app

The phone-width web app for Conso. See the [repository README](../README.md) for the overview and setup, and [DESIGN.md](DESIGN.md) for the design system.

```bash
npm install
npm run dev
```

- `app/` — screens for the three roles (`/contributor`, `/org`, `/admin`) and the API routes under `app/api/`.
- `components/` — the UI kit and role-specific components.
- `lib/conso/` — contract addresses and ABIs, the in-app wallet, on-device encryption, and the server handlers including the compute node.
