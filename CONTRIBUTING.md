# Contributing to BadgeQuest

Use the [local setup](README.md#run-locally) with Node 24 and Python 3.11 or newer. Public tracking works without credentials.

- Run `npm test` for web, Worker and Flask checks and `npm run build` for the frontend.
- For interaction changes, start the built site and run `npm run test:e2e` as described in the README. Include a screenshot for mobile changes.
- For badge thresholds, include a source and explain whether GitHub confirms the rule. Keep observed tiers separate from activity estimates.
- For parser changes, include a small anonymized fixture. Check both backends and update shared GraphQL documents when necessary.
- Keep pull requests focused. Explain what changed, how you checked it and any remaining limitations.

Use synthetic accounts and tokens in tests. Keep credentials, OAuth callback URLs containing codes, private project names and personal data out of issues, screenshots and commits.
