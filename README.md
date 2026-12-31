# Codebase City

Paste a public GitHub repository and explore it as a comic-style 3D city.

- Folders are districts, files are buildings, height follows lines of code.
- Arcs show imports between JavaScript and TypeScript files.
- Search, file preview, and links that reopen the same city and file.

## Run

Needs Node 22 or newer. Exploring a city needs no keys. The AI features need `DATABASE_URL`, `DIRECT_URL` and `GEMINI_API_KEY` in `.env`; run `npm run db:migrate` once to create the tables.

```powershell
npm install
```

```powershell
npm run dev
```

Open the address Vite prints (usually http://localhost:5173).

| Command | What it does |
|---|---|
| `npm test` | Unit tests |
| `npm run build` | Type check and production build |
| `npm start` | Serve the API and the built site on `PORT` (default 3001) |

## Limits

Public repositories only, 30 MB download, 1500 files, files up to 500 KB. Import roads skip files over 200 KB and package imports.

## Not built yet

Saved cities, and answers that stream in word by word. See [SPEC.md](SPEC.md).
