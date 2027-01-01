# Setup

Parts 1 to 5 get the project running on your own computer. Parts 6 to 13 put it online. You can stop after part 5 and still use everything with test data.

## 1. Install the tools

| Tool | Version | Check |
|---|---|---|
| Git | any recent | `git --version` |
| Node.js | 24 | `node --version` |
| pnpm | 12.31.0 | `npm install --global pnpm@12.31.0`, then `pnpm --version` |
| Docker | any recent, running | `docker info` |
| gitleaks | 8 | Optional. It scans each commit for secrets. [Install page](https://github.com/gitleaks/gitleaks#installing) |

The project has been run on Linux. macOS should work the same way. On Windows, use [WSL 2](https://learn.microsoft.com/windows/wsl/install) and keep the project inside the Linux file system.

Keep these ports free: 3000, 54321, 54322 and 54324.

## 2. Get the code

```bash
git clone https://github.com/samehsamirismail/WattPad-Downloader.git
cd WattPad-Downloader
pnpm install
pnpm exec playwright install chromium
```

On Linux, use `pnpm exec playwright install --with-deps chromium`, which also installs the system libraries Chromium needs.

## 3. Start it

1. Start the local Supabase and create the settings files. The first run downloads several Docker images.

   ```bash
   pnpm run setup
   ```

   This writes `.env` and `.env.worker` with fresh keys. Git ignores both files. Type `run`, because `pnpm setup` is a different command that belongs to pnpm.

2. Start the website and the worker.

   ```bash
   pnpm dev
   ```

3. Open http://localhost:3000 and create an account with any address, such as `me@example.test`.
4. Open http://localhost:54324 to read the email with the 6-digit code.

For sample content, leave `pnpm dev` running and use a second terminal:

```bash
pnpm demo
```

It creates two accounts with the password `sample password for local use`:

| Email | What it shows |
|---|---|
| `writer@local.test` | Six stories, one of them in Arabic. Three are published, and two have finished files. |
| `admin@local.test` | The admin pages. They ask you to set up an authenticator app on the first visit. |

To stop, press Ctrl+C and run `pnpm db:stop`. Your local data is kept. `pnpm db:reset` empties it.

### If something does not start

| What you see | What to do |
|---|---|
| `Missing or malformed environment variables: ...` | The listed names are missing from `.env`. Delete `.env` and `.env.worker`, then run `pnpm run setup` again. |
| `Cannot connect to the Docker daemon` | Start Docker. |
| `port is already allocated` | Another program uses one of the ports in part 1. Stop it. |
| Conversions stay on "Waiting" | The worker is not running. Look for its error in the `pnpm dev` output. |
| Conversions fail and the log mentions a sandbox | Your system does not let Chromium use its sandbox. Add `CHROMIUM_SANDBOX=off` to `.env` on your own computer only. |

## 4. Run the tests

These need nothing else running:

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm test:files
```

`test:files` makes real books and checks them with EPUBCheck.

These need the local Supabase and the built site. Stop `pnpm dev` first.

```bash
pnpm build
pnpm start
```

In a second terminal:

```bash
pnpm test:db
pnpm test:api
pnpm test:e2e
pnpm test:load
pnpm check:bundle
```

| Command | What it covers |
|---|---|
| `test:db` | Row-level security between two accounts, and the job queue |
| `test:api` | Sign-in, limits, attacks through text and files, and access to other people's items |
| `test:e2e` | The whole site in Chromium at 1280 and 320 pixels wide, with accessibility rules |
| `test:load` | 20 books of 100,000 words at the same time, within 60 seconds |
| `check:bundle` | No secret or source map in the files sent to browsers |

GitHub runs all of these except the load test on every pull request.

## 5. Change something

- Work on a branch and open a pull request.
- Change the database only with a new file in `supabase/migrations`. Then run `pnpm db:reset` and `pnpm db:types`.
- Change colors and sizes in `packages/shared/src/tokens.ts`, then run `pnpm tokens`.
- `.env.example` names every setting. Never commit a real value.

## Before you go online

Parts 6 to 13 follow the documentation of each service, but nobody has run them against real accounts yet. Do staging first and expect small differences. Menu names in dashboards also change.

These services cost money. Check their current prices before you start: Supabase Pro (one project for staging and one for production), Render, Resend, AWS S3 and a domain.

Two questions should be settled before real people sign up:

- Data would be stored in Frankfurt, Germany. Get advice on Saudi privacy law for that.
- The terms, privacy policy, minimum age (18 for now) and product name are not final.

Do parts 6 to 12 once for staging, with its own keys and projects. Then repeat them for production. Never reuse a key between the two.

## A free trial site

The `all` image runs the website and the worker in one container, which fits on Render's free plan (512 MB). Use it to try the site with a few people. It has no backups, and no bought domain. It sleeps after 15 minutes without visitors, and the next visit takes about a minute.

1. Do part 7, steps 1 to 9, on Supabase's free plan.
2. In Render, create a Docker web service from this repository on the free plan in Frankfurt. The health check path is `/api/health`.
3. Add the website and worker settings from `.env.example`, with `APP_ENV=staging`, `CLIENT_IP_HEADER=cf-connecting-ip`, `WORKER_SLOTS=1` and `CHROMIUM_SANDBOX=off`. `DATABASE_URL` signs in as `app_api`, and `WORKER_DATABASE_URL` as `app_worker`. Leave `RESEND_API_KEY` and `MAIL_FROM` empty.
4. Sign-in codes need a mailbox that can send them. With Gmail, turn on two-step sign-in and create an [app password](https://myaccount.google.com/apppasswords). People who sign up will see this address as the sender.
5. Add these settings too. The container applies the sign-in settings to Supabase when it starts.

   ```bash
   SUPABASE_PROJECT_REF=
   SUPABASE_ACCESS_TOKEN=
   SUPABASE_PLAN=free
   SMTP_HOST=smtp.gmail.com
   SMTP_USER=<your Gmail address>
   SMTP_PASSWORD=<the app password>
   SMTP_FROM=<your Gmail address>
   SMTP_SENDER_NAME=Samir Bookstore
   ```

6. When codes arrive, remove `SUPABASE_ACCESS_TOKEN` and `SMTP_PASSWORD` from Render, and delete the token in Supabase.

Without Resend, the site does not send its other emails: the notice that a data copy is ready, the one that an account already exists, and alerts to the owner.

## 6. Domain and email

1. Choose an address for the site, such as `app.your-domain.com`, and one for staging.
2. In [Resend](https://resend.com), add your domain and create the DNS records it shows.
3. Create two API keys that can only send. One is `RESEND_API_KEY`. The other is the SMTP password for Supabase.

## 7. Supabase

1. Create a project in the Frankfurt region (`eu-central-1`). Save the database password in a password manager.
2. Turn off the Data API in the project settings.
3. Copy the *Session pooler* connection string from the Connect window. It signs in as `postgres.<project ref>`. This is `DATABASE_OWNER_URL`.
4. Create the tables from your computer:

   ```bash
   pnpm exec supabase db push --remote="<DATABASE_OWNER_URL>"
   ```

5. Make two passwords with `openssl rand -hex 24`, and set them in the SQL editor:

   ```sql
   alter role app_api password '<first password>';
   alter role app_worker password '<second password>';
   ```

6. Build two more connection strings from the one in step 3. Replace the user with `app_api.<project ref>` for the website and `app_worker.<project ref>` for the worker, each with its own password. These are the two values of `DATABASE_URL`.
7. In Storage, create a bucket named `private`. Leave *Public bucket* off and set the file size limit to 50 MB.
8. Download the database certificate from the database settings. Replace its line breaks with `\n` to get `DATABASE_CA_CERT`.
9. Create a secret API key (`sb_secret_...`) for `SUPABASE_SECRET_KEY`.
10. Apply the sign-in settings. Create `.env.staging` on your computer, which git ignores:

    ```bash
    APP_ORIGIN=https://staging.your-domain.com
    SUPABASE_PROJECT_REF=
    SUPABASE_ACCESS_TOKEN=
    SMTP_PASSWORD=
    SMTP_FROM=no-reply@your-domain.com
    SMTP_SENDER_NAME=
    SMS_PROVIDER=off
    SOCIAL_PROVIDERS=
    ```

    The access token comes from your Supabase account page. See what would change, then apply it:

    ```bash
    node --env-file=.env.staging scripts/apply-hosted-settings.ts
    node --env-file=.env.staging scripts/apply-hosted-settings.ts --apply
    ```

    Delete the access token afterwards.

## 8. Facebook and Apple sign-in (optional)

Leave `SOCIAL_PROVIDERS` empty to skip this part. The buttons then stay hidden. In both services the return address is `https://<project ref>.supabase.co/auth/v1/callback`.

- Facebook: create an app at [developers.facebook.com](https://developers.facebook.com) with Facebook Login, and add the return address. Put `FACEBOOK_APP_ID` and `FACEBOOK_APP_SECRET` in `.env.staging`.
- Apple: you need a paid developer account. Create an App ID, a Services ID and a key for Sign in with Apple. `APPLE_CLIENT_ID` is the Services ID. Make the web secret from the key as the [Supabase guide](https://supabase.com/docs/guides/auth/social-login/auth-apple) describes, and put it in `APPLE_WEB_SECRET`. It expires after 6 months at most, so set a reminder. The website and worker also need `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY` and `APPLE_CLIENT_ID`, which you add to both services in Render.

Set `SOCIAL_PROVIDERS` to `facebook`, `apple` or `facebook,apple`, in `.env.staging` and in Render. Then run the script from part 7 again.

## 9. Backup storage

1. In AWS, create an S3 bucket. Keep all public access blocked, and add a lifecycle rule that deletes objects after 30 days.
2. Create an IAM user that can only use `s3:PutObject` and `s3:GetObject` in this bucket. Its keys are `BACKUP_AWS_KEY_ID` and `BACKUP_AWS_SECRET`.
3. Install [age](https://github.com/FiloSottile/age) and run `age-keygen -o backup-key.txt`. The line that starts with `age1` is `BACKUP_PUBLIC_KEY`.
4. Store `backup-key.txt` offline in two places and delete it from your computer. Without it, nobody can read the backups.

## 10. Images and Render

1. In GitHub, open Settings, Environments. Create `staging` and `production`, and add yourself as a required reviewer for `production`.
2. In Settings, Secrets and variables, Actions, create the variable `RELEASE` with the value `on`.
3. Push to `main`. The Release workflow builds three images. Its staging step fails this first time, because Render has no services yet.
4. Let Render read the images. Either make the three packages public on GitHub, or add a GitHub token with `read:packages` as a registry credential in Render and name it in the `image` line of each service.
5. In Render, create a Blueprint from this repository. Use the file `render.staging.yaml` for staging and `render.yaml` for production. Render asks for each value. Make the three random keys with `openssl rand -hex 32`. `TOKEN_ENCRYPTION_KEY` must be the same for the website and the worker.
6. Add your domain to the website service and create the DNS record Render shows.
7. In each GitHub environment, add the secret `RENDER_API_KEY` and the variables `APP_ORIGIN`, `RENDER_WEB_ID`, `RENDER_WORKER_ID` and `RENDER_OPS_ID`. The IDs are in the address of each service page and start with `srv-` or `crn-`.
8. Run the failed staging step again.

From now on, each merge to `main` runs the tests, builds the images, updates the database and releases to staging. Production waits for your approval in GitHub and uses the same images.

To undo a release, redeploy the previous image in Render. Fix a bad migration with a new one.

## 11. Lock it down

- In Supabase, allow database connections only from Render's outbound addresses. The default addresses are shared with other Render customers, so buy dedicated ones before launch.
- Turn on two-step sign-in for GitHub, Render, Supabase, AWS, Resend, Meta and Apple.
- Turn on branch protection for `main`, and require the CI checks.
- Check that visitors cannot fake their address. Send 21 wrong sign-ins to staging within 15 minutes, each with a different `X-Forwarded-For` header and a different email. The last one must answer 429. Then try a made-up `CF-Connecting-IP` header, which must not get a new allowance.
- Convert a story to PDF on staging. If it fails and the worker log mentions a sandbox, the host does not allow Chromium's sandbox. `CHROMIUM_SANDBOX=off` makes it work, with one protection less. Record that decision for the security audit.

## 12. First admin and monitoring

1. Create your account on the site.
2. Find your user ID in Supabase under Authentication, and run this in the SQL editor:

   ```sql
   select app.grant_admin('<user id>', true, 'first admin');
   ```

3. Open `/admin` and set up an authenticator app.
4. Let an outside monitor check `/api/health` and `/api/health/worker` every minute.
5. Start the `ops` service once by hand in Render, and check that a file appears in the backup bucket.

## 13. Test a restore

Do this once before launch and again every few months. Restore only into a new, empty project.

1. Do part 7, steps 1 to 7, for a new Supabase project.
2. Download the newest file from `database/` and the newest file from `deleted-users/` in the backup bucket, into one folder with `backup-key.txt`.
3. Build the image and run the restore:

   ```bash
   docker build --target ops --tag ops .
   docker run --rm --user "$(id -u)" --volume "$PWD/backup:/backup" \
     --env DATABASE_OWNER_URL="<new project>" --env DATABASE_CA_CERT="<certificate>" \
     ops restore /backup/backup-key.txt /backup/<name>.dump.age /backup/<name>.txt
   ```

It also deletes again every user who had deleted their account in the 30 days before the backup. Accounts deleted after that backup need to be removed by hand. Everyone has to sign in again. Covers and finished books are not part of the backup.

## Turning on text messages

1. Choose a provider. A Saudi sender name may need a commercial registration, so ask the provider first.
2. Add its request to `sendSms` in `packages/core/src/sms.ts`, and its name and keys to `packages/core/src/env.ts`.
3. Make a hook secret: `echo "v1,whsec_$(openssl rand -base64 32)"`.
4. Set `SMS_PROVIDER` and `SMS_HOOK_SECRET` in Render and in `.env.staging`, and run the script from part 7 again.

`SMS_DAILY_CAP` (100) and `SMS_COUNTRIES` (`+966`) limit what it can cost.

## Before launch

- [ ] A lawyer has reviewed the terms, the privacy policy and where data is stored
- [ ] Minimum age and countries are decided. Change `WORDING` in `packages/shared/src/limits.ts`.
- [ ] The load test passes against staging
- [ ] Books open correctly in Apple Books, Google Play Books, Kindle and Kobo
- [ ] The site has been tried in Firefox and Safari, and with a screen reader
- [ ] A restore has worked
- [ ] Someone who did not build this has done a security audit

## Where this differs from the architecture document

- The mobile apps, and the parts of the API that only they need, are left for the next step.
- There are more settings: `SMS_PROVIDER`, `SOCIAL_PROVIDERS`, `CLIENT_IP_HEADER`, `CONTACT_EMAIL`, `CHROMIUM_SANDBOX`, `CHROMIUM_PATH` and `BACKUP_AWS_REGION`. `APPLE_CLIENT_IDS` is `APPLE_CLIENT_ID` until the apps exist.
- A route `/auth/confirm` asks people to prove who they are again before a sensitive change.
- The local Supabase settings are in `config.jsonc`.
