# Codebase City

Turn a code project into a comic-style 3D city you can walk through, and ask an AI to explain it.

![A project shown as a city, with one file's details open](docs/city.jpg)

**[Try it live](https://codebase-city.onrender.com/)**. It runs on a free plan, so the first visit can take about a minute to wake up.

## What it does

- **See a whole project at once.** Folders are districts, files are buildings, height follows lines of code, colour shows the type of file.
- **Follow the connections.** Arcs show which files use each other, for JavaScript, TypeScript, Python, Dart, Java, Kotlin, C, C++, C#, Go, Rust, PHP, Ruby, Swift, stylesheets, web pages and more.
- **Understand the code.** Get a detailed overview of the whole project, a summary of any file or a line-by-line walk through it. Ask a question and it flies you to the files that answer it.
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
| `APP_URL` | The site's address when it is not `http://localhost:5173` (Render's address is picked up by itself) |

Run `npm run db:migrate` once to create the tables. For sign-in, register an OAuth app under GitHub → Settings → Developer settings, with the callback URL `http://localhost:5173/api/auth/callback`.

| Command | What it does |
|---|---|
| `npm test` | Unit tests |
| `npm run build` | Type check and production build |
| `npm start` | Serve the API and the built site on `PORT` (default 3001) |

GitHub runs the tests and the build on every push ([checks](.github/workflows/ci.yml)).

## Put it online (Render)

1. Push this repository to GitHub.
2. In Render, choose **New → Blueprint** and pick the repository. It reads [render.yaml](render.yaml).
3. Type the values from your `.env` into Render when asked.
4. In your GitHub OAuth app, add `https://<your-address>/api/auth/callback` as a redirect URI.

## Privacy and security

- `.env`, key files and files that look like they hold a password are never sent to the AI. This check is a best guess, not a guarantee.
- On Gemini's free tier, Google may use what is sent to improve its products. Don't allow AI for private work.
- Signing in stores your GitHub id and username only: no password and no access token. You can delete your account in the app.

## Limits

Public repositories only, 30 MB download, 1500 files, files up to 500 KB. Import arcs skip files over 200 KB and outside packages.
