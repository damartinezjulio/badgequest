# BadgeQuest

**[Open BadgeQuest](https://damartinezjulio.github.io/badgequest/)** · [Try an example profile](https://damartinezjulio.github.io/badgequest/?user=octocat) · [Contribute](CONTRIBUTING.md)

Enter a GitHub username to see public achievements, check the next tier, and learn how to earn each badge. Public lookups work without signing in. Optional GitHub sign-in includes activity from private repositories you select.

[![BadgeQuest showing five earned badges, tier indicators, and progress toward Starstruck](docs/desktop.png)](https://damartinezjulio.github.io/badgequest/)

## Explore a profile

- Select a badge to see the goal for each tier. Starstruck links to the profile’s most-starred original public repository.
- Swipe left or right across the grid to switch between all, unlocked, locked and archived badges. The tabs do the same thing.
- Open a badge, then swipe up or down to browse the filtered collection in order. Use the on-screen arrows or the ↑ and ↓ keys on desktop. On short screens, swipe over the artwork to change badges and scroll over the text to read.
- Sort by name or tier. The badge guide lists eight core achievements, seven archived achievements and five separate profile highlights. Dark mode is the default for new visitors. The app respects the device’s reduced-motion setting.
- Use **Share profile** to copy a link such as `/?user=octocat`. Visitors need access to the same running instance. Theme preference stays in the browser.

[Mobile layout](docs/mobile.png)

## Run locally

Use Node.js 24 and Python 3.11 or newer with internet access. On macOS or Linux, run the following from the project directory.

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r apps/api/requirements.txt pytest
npm ci
npm run build
npm run api
```

Open [localhost:4173](http://localhost:4173). Set `DEFAULT_USER` to choose a different initial profile or `PORT` to change the port.

For live frontend edits, keep the API running on port 4173 and run `npm run dev` from a second terminal. Vite proxies the profile and artwork requests to Flask. Open the address Vite prints, usually [localhost:5173](http://localhost:5173).

For Docker, run `docker build -t badgequest .` and then `docker run --rm -p 127.0.0.1:4173:4173 badgequest`. The container uses Gunicorn. The Flask development server is intended for local use.

On networks with a private certificate authority, supply your trusted CA bundle with Docker BuildKit's optional `--secret id=ca,src=/path/to/bundle.pem` build flag. For runtime requests, mount that same file read-only at `/run/ca.pem` and set `REQUESTS_CA_BUNDLE=/run/ca.pem`.

## GitHub Pages

The Pages workflow publishes the Vite frontend at the repository path. The separate [Worker API](docs/pages.md) reads public GitHub profiles and handles GitHub App authorization. The API works with public profiles before an app is registered. For private counts, [install BadgeQuest Tracker](https://github.com/apps/badgequest-tracker/installations/new) on the repositories you choose, then sign in with GitHub. Private sessions on Pages last up to one hour and end on reload. Public links contain only a username.

For your own fork, follow the [deployment guide](docs/pages.md) and set the repository variable `BADGEQUEST_API_ORIGIN`. Keep secrets on the API host. A fork does not deploy by default.

## GitHub sign-in on Flask

On a configured instance, select **Sign in with GitHub**. Install the GitHub App on the repositories you want to include, then authorize your account. Organization repositories may need owner approval. Open your own profile to see the **Only you** panel. Use **Manage access** to change the repository selection, then reload. Profile links always omit these counts.

### One-time setup for a personal instance

Only enable registration on a private instance you control. Before starting the server, set the exact browser origin and the GitHub login that will own the app. For example, for local use run

```sh
export BADGEQUEST_ORIGIN=http://127.0.0.1:4173
export BADGEQUEST_SETUP_OWNER=your-github-login
npm run api
```

Use HTTPS on a hosted instance. For Vite, specify the frontend origin. Open that exact address and choose **Sign in with GitHub → Set up on GitHub**. Confirm the private app on GitHub while signed in as the configured owner. GitHub will return you to the installation and sign-in steps. If you stop after installation, reopen BadgeQuest and sign in again.

The server saves the client ID, client secret, slug and origin in `~/.config/badgequest/github.json` with owner-only permissions. Set `BADGEQUEST_APP_FILE` to use another persistent location outside the project. Mount a private writable directory when using Docker. Avoid changing the origin after setup. The registration response’s private key and webhook secret are discarded.

### Existing GitHub App

Set `BADGEQUEST_ORIGIN`, `GITHUB_APP_CLIENT_ID`, `GITHUB_APP_CLIENT_SECRET` and `GITHUB_APP_SLUG` on the server. Leave `BADGEQUEST_SETUP_OWNER` unset. Register the callback URL as `<origin>/api/auth/callback` and optionally use `<origin>/?connect=installed` as the setup URL. Disable webhooks and request read-only Contents, Pull requests and Discussions permissions. GitHub includes read-only metadata. Contents permission allows reading repository files. BadgeQuest uses it to check commit credits and never requests file contents. Keep secrets out of source control, browser settings and access logs. Disable query-string logging for the callback routes.

For Flask, use one threaded server worker. OAuth state and access tokens live in server memory. The browser gets an HTTP-only session cookie. Sessions last up to one hour and end on server restart or sign-out. To withdraw authorization permanently, revoke it in [GitHub settings](https://github.com/settings/apps/authorizations). The server sends only aggregate activity to the signed-in profile and keeps it out of public caches.

## What the numbers mean

The backend reads the public achievements tab to identify badges and tiers. It uses unauthenticated GitHub search to estimate merged pull requests and stars on a single original repository. Profile results are cached in memory for up to five minutes and activity estimates for up to 15 minutes. There is no database. Requested usernames appear in URLs and may appear in server access logs.

GitHub can hide achievements and change its page structure. A locked card means the badge was not visible. The Archive tab includes retired, disabled and staff-only achievements. These only enter a profile’s completion total when visible on that profile. Finishing Touch has limited availability. Private activity, indexing delays, and transferred repositories can all affect estimates. Search rate limits can temporarily hide counts. Opening Pair Extraordinaire searches public commits for co-author trailers and checks up to 24 candidates on Flask or 12 on the Worker against merged pull requests. Each repository and PR number counts once. Opening Galaxy Brain checks the first page of answered discussions the person commented on and verifies who wrote the accepted answer. Both checks can miss work. Public search cannot establish GitHub’s private totals or guarantee eligibility.

While signed in, the panel shows GitHub’s contribution calendar total for the past year, visible private repository count, merged PRs you authored and accepted discussion answers. These are GitHub API totals within its visibility rules. Repositories outside the app’s access and hidden achievement data can still be missing.

**Scan co-authored PRs** checks your merged PRs in pages of 30. Each PR counts once if you and another GitHub account share credit on the merge commit or one of the first 12 commits. The scan reads up to eight authors per commit. It flags incomplete checks and can miss unlinked credits or PRs opened by others. GitHub does not expose the official Pair Extraordinaire count.

A plus sign indicates a lower bound from the awarded tier. The tracker takes the highest applicable count to avoid double counting. To record additional activity, enter a personal total in the badge details. It stays in browser storage for that username and can be cleared. Profile links omit personal totals. GitHub remains the source of awarded tiers.

## Project layout

- `apps/web` is the Vite workspace. Each feature in `src/features` owns its styles and behavior. The profile feature handles lookups and sharing. The account feature handles sign-in and personal stats. The badges feature owns the catalog, grid and viewer. The hero feature draws the banner. Shared controls, styles and motion helpers live in `src/shared`.
- `apps/api` serves the built web application and routes requests to the profile, progress and artwork modules in `features`. The public GitHub client lives in `github.py`. Registration, OAuth sessions and viewer-only queries are separate modules in `features`.
- `apps/worker` implements the API for GitHub Pages. It shares GitHub GraphQL documents with Flask.
- `tests/e2e` exercises the running application in Chromium. The web and API unit tests live beside their respective apps.

## Banner

Three.js builds the beveled medal from extruded shapes with an enamel face, a raised pearl star, studio reflections and soft shadows. It responds to pointer movement and browser zoom. Two canvas layers draw a simulated night sky with drifting stars, diffraction spikes, occasional meteors and violet ribbons.

A Web Worker renders the 3D scene onto an OffscreenCanvas. The page displays a high-resolution poster while it starts, and the search field works during the initial lookup. The animation sleeps when offscreen or in a hidden tab. With reduced motion enabled, visitors see a still image and skip the Three.js download. Devices without worker canvas support or WebGL 2 use the same image with gentle motion. To regenerate the image after changing the model, start Vite and run `python tools/poster.py` with Playwright installed. Set `DEV_URL` if Vite runs on a different port.

## Test and contribute

With the virtual environment active, run `npm test` for offline checks. Run `npm run format` to format the frontend. Include a source for proposed threshold changes and a small fixture for parser changes.

For the browser suite, run the built app with `npm run api` and use a second terminal with the same virtual environment active.

```sh
python -m pip install playwright
python -m playwright install chromium
npm run test:e2e
```

The browser tests use live public profiles. Results can change as people earn badges. Account tests simulate the GitHub flow and use no credentials. They also check mobile gestures, keyboard navigation and the banner with WebGL, zoom, reduced motion and a fallback renderer. Set `BASE_URL` to test another running instance.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for test commands, badge data requirements and privacy guidelines.

## License and credits

BadgeQuest source code is available under the [MIT License](LICENSE). The code license excludes third-party artwork, trademarks and fonts.


BadgeQuest is independent of GitHub. GitHub provides the badge images and profile data. The [community achievement guide](https://github.com/Schweinepriester/github-profile-achievements) documents the estimated thresholds and provides reference artwork for locked badges. See also [GitHub’s profile reference](https://docs.github.com/en/account-and-profile/reference/profile-reference). DM Sans is distributed under the [SIL Open Font License](apps/web/public/static/OFL.txt).
