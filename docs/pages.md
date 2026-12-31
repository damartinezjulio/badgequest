# Deploy BadgeQuest on GitHub Pages

GitHub Pages serves the frontend. A separate Cloudflare Worker provides public profile parsing, badge images, progress and optional GitHub App authorization. You can also run the complete app locally with Flask by following the [README](../README.md).

## Deploy the API

1. With Node 24 installed, run `npm ci` and `npm run test:api` from the repository root. The Worker entry point is `apps/worker/dist/server/index.js`. The runtime must provide HTMLRewriter and Web Crypto.
2. Create a Worker with an HTTPS address and a private R2 bucket bound as `BUCKET`. The bucket holds the encrypted GitHub App registration. Leave public bucket access off.
3. Set the following runtime values on the API host. Redeploy after changing them.

| Name | Value |
| --- | --- |
| `BQ_PAGES` | Full Pages URL with the repository path and trailing slash, such as `https://your-login.github.io/badgequest/` |
| `BQ_ORIGIN` | HTTPS origin of your Worker without a trailing slash |
| `BQ_OWNER_ID` | Owner's numeric GitHub user ID for registration, available from `gh api user --jq .id` |
| `BQ_ENCRYPTION_KEY` | Secret generated with `openssl rand -base64 32`. Keep it private and stable. Losing it requires a fresh registration. |

Only the frontend origin receives cross-origin access. Test `/api/profile?user=octocat` anonymously from your API address. Expect a JSON profile. Check that the host accepts OPTIONS preflight requests.

## Publish the frontend

1. In **Settings → Pages**, choose **GitHub Actions**. Add `BADGEQUEST_API_ORIGIN` under **Settings → Secrets and variables → Actions → Variables**. Use the Worker origin. This value is public. The upstream workflow supplies its own default.
2. Push to `main` or run **GitHub Pages** under Actions. Review the deployment URL in the completed run.
3. Check the initial profile, search for another account, then use Share profile. The link should keep your repository path and include only the username.

For a local Pages build, set `VITE_API_ORIGIN` to your API origin and run `npm run build -w @badgequest/web -- --base /badgequest/`. Adjust the path for a renamed repository. All Vite variables are visible to visitors.

## Optional private contributions

Visit `/setup` on the Worker as the configured GitHub owner. Approve the public app manifest. The API verifies the owner ID and the requested read-only permissions before saving the client credentials. It discards the webhook secret and PEM. If you already have a public GitHub App, use `GITHUB_APP_CLIENT_ID`, `GITHUB_APP_CLIENT_SECRET` and `GITHUB_APP_SLUG` on the Worker instead. Use the Pages URL as the OAuth callback, disable webhooks and request read-only Contents, Discussions and Pull requests. The app needs Contents for commit credits and does not fetch file contents.

Visitors select repositories during installation and authorize their own GitHub accounts. Organization policy can require administrator approval. Private totals reflect only data GitHub makes available. GitHub decides which achievements to award.

The browser temporarily keeps an encrypted OAuth flow in session storage while redirecting to GitHub. The API exchanges the authorization code with PKCE and returns an opaque session grant. The grant stays in tab memory for up to one hour. Refreshing discards it. Signing out also requests token revocation at GitHub. You can remove the app in [GitHub settings](https://github.com/settings/apps/authorizations). The API returns aggregate private counts and excludes them from public caches.
