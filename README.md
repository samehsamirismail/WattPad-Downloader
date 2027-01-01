# Samir Bookstore

<img src="apps/web/public/icon-192.png" alt="App icon: a shop awning over an open book" width="96">

A website for writing stories, publishing them for anyone to read, and downloading them as EPUB or PDF books. Writers can start on an empty page or bring in a story they already have by pasting or uploading it. It works on phones and computers, in English and Arabic.

It does not fetch anything from Wattpad. Wattpad's terms do not allow scraping, so writers bring their own text. This project has no connection to Wattpad.

![Home page with an open book to write in: the story title on the left page and the first lines on the right](docs/screenshots/home.png)

## What works today

- A home page with an open book to write in. The first lines move into a new story once you have an account. For an Arabic story the two pages change sides.
- One press on "Start writing", or on "Write" in the phone's bottom bar, opens an empty page
- Publishing: the writer puts a story at its own address, where anyone can read it without an account. Later edits stay private until the writer publishes them, and a story can be taken down at any time.
- A "Read" page that lists published stories, newest first
- Accounts with email and a password, a list of active sessions, a copy of your data, and account deletion
- Stories with a cover, up to 200 chapters and 500,000 words. A story without a picture gets a plain cover in one of six colors, the same on the website and in the finished file.
- Chapters by pasting, or from a DOCX, TXT or HTML file that is split into chapters for review
- An editor that saves by itself, keeps text through a lost connection, and asks what to do when two devices changed the same chapter
- EPUB files that pass EPUBCheck, and PDF files in A4 or A5 with page numbers and bookmarks
- Copyright reports, and admin pages to review them, block stories and suspend users
- An [Android app](#android-app) that opens the website full screen, with file picking and downloads that are not tested yet

## What is still open

- The website is online as a trial at https://samir-bookstore.onrender.com, on free plans. It sleeps after 15 minutes without visitors, and the next visit takes about a minute. The full hosting steps in [SETUP.md](SETUP.md), with backups and a domain, have not been tried.
- Creating an account on the trial website does not work yet, because its sign-in emails are not set up. The public pages work. Writing, publishing and downloading have only been tested on a local computer.
- Facebook and Apple sign-in are built but need developer accounts. Facebook was tested against a stand-in, and Apple has not been tested.
- Text message sign-in needs an SMS provider. On your own computer, test messages arrive in the local mailbox instead.
- The iPhone app is not built.
- The terms and privacy pages are drafts that need legal review.

## Screenshots

These show the website running on a local computer with the sample stories from `pnpm demo`. The home page is at the top of this file.

### On a phone

| Home page | Published story | Library | Editor |
|---|---|---|---|
| <img src="docs/screenshots/home-phone.png" alt="Home page on a phone, with a title and a first page to write on" width="200"> | <img src="docs/screenshots/read-phone.png" alt="A published story on a phone, with its cover, a Start reading button and the chapter list" width="200"> | <img src="docs/screenshots/library-phone.png" alt="Library on a phone, with two covers in a row and a bottom bar for Read, Write, Library and Account" width="200"> | <img src="docs/screenshots/editor-phone.png" alt="Chapter editor on a phone, with formatting buttons and a Saved label" width="200"> |

### Library

![Library showing sample stories as a shelf of covers, three of them published and two with finished files](docs/screenshots/library.png)

### Chapters

![Chapters tab of a story, with four chapters and buttons to paste text or upload a file](docs/screenshots/chapters.png)

### Editor with an Arabic story

![Chapter editor showing Arabic text from right to left, with the chapter list on the left](docs/screenshots/editor-arabic.png)

### Publish

![Publish tab with the cover, title and author name that readers will see](docs/screenshots/publish.png)

### Read

![Read page with three published stories, one of them in Arabic](docs/screenshots/read.png)

![A chapter of a published story with a Next chapter button](docs/screenshots/read-chapter.png)

### Convert and download

![Convert tab with EPUB and PDF choices and two finished files to download](docs/screenshots/convert.png)

## Android app

[Download the APK](https://github.com/samehsamirismail/WattPad-Downloader/raw/main/apps/android/samir-bookstore-0.2.0.apk) on a phone with Android 10 or later and open the file. Android asks you to allow installs from your browser, because the app does not come from Google Play.

The app opens the trial website and does not work without it. To use your own site instead, see the [Android guide](apps/android/README.md).

An earlier build opened the home page on a simulated Android 11 phone. Version 0.2.0 has not been opened on a phone yet. Sign-in, file upload, downloads and real phones have not been tested in the app.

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

Open http://localhost:3000. Emails arrive at http://localhost:54324 and never leave your computer.

For sample stories, leave the site running and use a second terminal:

```bash
pnpm demo
```

Then sign in as `writer@local.test` with the password `sample password for local use`. The account `admin@local.test` has the same password and opens the admin pages, after you set up an authenticator app. Both exist only on your computer.

To stop, press Ctrl+C and run `pnpm db:stop`. Your data is kept.

[SETUP.md](SETUP.md) covers each step in detail, the tests, and how to put the site online.

## How it is built

| Folder | Contents |
|---|---|
| `apps/web` | Next.js website and API |
| `apps/worker` | Reads uploads and makes the EPUB and PDF files |
| `apps/android` | Android app that shows the website |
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
| `pnpm test:files` | Makes sample books and checks them with EPUBCheck |
| `pnpm db:stop` | Stops the local Supabase |
| `pnpm db:reset` | Empties the local database and creates it again |

The database, API, browser and load tests need the local Supabase and a built site. See [SETUP.md](SETUP.md#4-run-the-tests).
