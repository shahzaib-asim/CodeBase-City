# Codebase City

Turn a code project into a comic-style 3D city you can walk through, and ask an AI to explain it.

![A project shown as a city, with one file's details open](docs/city.jpg)

<!-- Add here once you have them: the live link, and the demo video. -->

## What it does

- **See a whole project at once.** Folders are districts, files are buildings, height follows lines of code, colour shows the type of file.
- **Follow the connections.** Arcs show which JavaScript and TypeScript files import each other.
- **Understand the code.** "Explain this file" walks through it line range by line range. Ask a question and it flies you to the files that answer it.
- **Open your own folder.** It is read in the browser, and nothing is sent unless you allow AI for it.
- **Make it yours.** A calm or lively city, a resizable panel, links that reopen the same city and file, and saved cities after signing in with GitHub.

![The start page](docs/start.jpg)

## How it works

```mermaid
flowchart LR
  subgraph Browser
    UI[React and three.js city]
    Folder[Folder on your PC]
  end
  subgraph Server[Node and Express server]
    Repo[Download and read repo]
    AI[Index, search, explain]
    Auth[Sign-in and saved cities]
  end
  GitHub[(GitHub)]
  Gemini[Google Gemini]
  DB[(PostgreSQL with pgvector)]

  UI -->|repo link| Repo --> GitHub
  Folder -->|read locally| UI
  UI -->|question| AI
  Folder -.->|only if you allow AI| AI
  AI --> Gemini
  AI --> DB
  UI --> Auth --> DB
  Auth --> GitHub
```

To answer a question, the server splits the code into pieces and stores each with an *embedding* (a list of numbers describing its meaning) in PostgreSQL. It embeds your question the same way, finds the closest pieces and gives only those to Gemini.

## Built with

React, TypeScript, three.js (React Three Fiber), Vite, Node, Express, PostgreSQL with pgvector, Prisma, Google Gemini.

## Run it

Needs Node 22 or newer. Exploring a city needs no keys.

```powershell
npm install
```

```powershell
npm run dev
```

Open the address Vite prints (usually http://localhost:5173).

### Settings in `.env`

| Name | Needed for |
|---|---|
| `DATABASE_URL`, `DIRECT_URL` | AI and accounts (PostgreSQL with pgvector) |
| `GEMINI_API_KEY` | AI |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | Sign in with GitHub |
| `APP_URL` | The site's address when it is not `http://localhost:5173` |

Run `npm run db:migrate` once to create the tables. For sign-in, register an OAuth app under GitHub → Settings → Developer settings, with the callback URL `http://localhost:5173/api/auth/callback`.

| Command | What it does |
|---|---|
| `npm test` | Unit tests |
| `npm run build` | Type check and production build |
| `npm start` | Serve the API and the built site on `PORT` (default 3001) |

GitHub runs the tests and the build on every push ([checks](.github/workflows/ci.yml)).

## Privacy and security

- `.env`, key files and files that look like they hold a password are never sent to the AI. This check is a best guess, not a guarantee.
- On Gemini's free tier, Google may use what is sent to improve its products. Don't allow AI for private work.
- Signing in stores your GitHub id and username only: no password and no access token. You can delete your account in the app.

## Limits

Public repositories only, 30 MB download, 1500 files, files up to 500 KB. Import arcs skip files over 200 KB and package imports.
