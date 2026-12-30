# WattPad-Downloader

A website where writers paste or upload stories they own, or may use, and download them as EPUB or PDF books. It handles English and Arabic text, including right-to-left pages.

It does not fetch anything from Wattpad. Wattpad's terms do not allow scraping, so writers bring their own text. This project has no connection to Wattpad.

## What works today

- Accounts with email and a password, Facebook and Apple sign-in, active session list, and account deletion
- Stories with a cover, up to 200 chapters and 500,000 words
- Chapters by pasting, or from a DOCX, TXT or HTML file that is split into chapters for review
- An editor that saves by itself, keeps text through a lost connection, and asks what to do when two devices changed the same chapter
- EPUB files that pass EPUBCheck, and PDF files in A4 or A5 with page numbers and bookmarks
- Copyright reports, and admin pages to review them, block stories and suspend users

Text message sign-in is built but switched off, because no SMS provider has been chosen. The mobile apps are not built yet.

The product name on screen ("Story to Book") is a placeholder. The terms and privacy pages are drafts that need legal review.

## Screenshots

These show the website running on a local computer with the sample stories from `pnpm demo`.

### Home page

![Home page with a sample book, its chapter list, and preview pages in English and Arabic](docs/screenshots/home.png)

### Library

![Library listing six sample stories, two of them marked Ready](docs/screenshots/library.png)

### Chapters

![Chapters tab of a story, with four chapters and buttons to paste text or upload a file](docs/screenshots/chapters.png)

### Editor with an Arabic story

![Chapter editor showing Arabic text from right to left, with the chapter list on the left](docs/screenshots/editor-arabic.png)

### Convert and download

![Convert tab with EPUB and PDF choices and two finished files to download](docs/screenshots/convert.png)

### Library on a phone

<img src="docs/screenshots/library-phone.png" alt="The library in a phone-width browser window" width="300">

## Run it on your computer

You need [Node.js 24](https://nodejs.org), [Docker](https://docs.docker.com/get-docker/) (running) and Git.

```bash
git clone https://github.com/samehsamirismail/WattPad-Downloader.git
cd WattPad-Downloader
npm install --global pnpm@12.31.0
pnpm install
pnpm exec playwright install chromium
pnpm run setup
pnpm dev
```

Open http://localhost:3000. Emails arrive at http://localhost:54324 and never leave your computer. For sample stories, run `pnpm demo` in a second terminal.

[SETUP.md](SETUP.md) covers each step in detail, the tests, and how to put the site online.

## How it is built

| Folder | Contents |
|---|---|
| `apps/web` | Next.js website and API |
| `apps/worker` | Reads uploads and makes the EPUB and PDF files |
| `apps/ops` | Database migration, nightly backup and restore |
| `packages/core` | Server code: data access, sign-in, limits, email. Never imported by the browser. |
| `packages/shared` | Schemas, API client and design values that the browser may use |
| `supabase` | Database schema and local settings |
| `tests` | Unit, database, API, file, browser and load tests |

Supabase provides Postgres, sign-in and file storage. The job queue is a Postgres table, so there is no separate queue service. Every table has row-level security, and each server signs in to the database with its own limited login.

## Commands

| Command | What it does |
|---|---|
| `pnpm dev` | Website and worker, restarting when code changes |
| `pnpm build`, then `pnpm start` | The same as hosted |
| `pnpm typecheck` and `pnpm lint` | Code checks |
| `pnpm test` | Unit tests |
| `pnpm db:reset` | Empties the local database and creates it again |

The other tests need a running site. See [SETUP.md](SETUP.md#4-run-the-tests).
