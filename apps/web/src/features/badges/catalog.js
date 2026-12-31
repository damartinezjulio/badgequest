export const gh = 'https://github.com/'
export const guideUrl = gh + 'Schweinepriester/github-profile-achievements'
export const tiers = ['default', 'bronze', 'silver', 'gold']
export const cap = (s) => s[0].toUpperCase() + s.slice(1)
export const catalog = {
  'pull-shark': {
    name: 'Pull Shark',
    unit: 'merged pull requests',
    goals: [2, 16, 128, 1024],
    hint: 'Get pull requests merged. Start with a project you use, check its contribution guide, and look for a reproducible bug.',
    action: 'Find good first issues',
    url: 'search?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22+no%3Aassignee&type=issues',
  },
  'pair-extraordinaire': {
    name: 'Pair Extraordinaire',
    unit: 'co-authored PRs',
    goals: [1, 10, 24, 48],
    hint: 'Collaborate on a change with another contributor. Credit both authors on a commit using Co-authored-by and get the pull request merged.',
    action: 'See how to credit co-authors',
    url: 'https://docs.github.com/en/pull-requests/committing-changes-to-your-project/creating-and-editing-commits/creating-a-commit-with-multiple-authors',
  },
  quickdraw: {
    name: 'Quickdraw',
    unit: 'Close an issue or PR within 5 minutes',
    goals: [1],
    hint: 'Close an issue or pull request within five minutes of opening it. If you ever spot a duplicate right after opening an issue, link the original and close yours.',
  },
  yolo: {
    name: 'YOLO',
    unit: 'Merge your own PR without review',
    goals: [1],
    hint: 'Merge your own pull request without a review. Only do this where it makes sense, like a personal project that doesn’t require review.',
  },
  'public-sponsor': {
    name: 'Public Sponsor',
    unit: 'Sponsor open source on GitHub',
    goals: [1],
    hint: 'Sponsor an eligible developer or organization through GitHub Sponsors with public visibility. Check the amount and billing frequency before confirming.',
    action: 'Explore GitHub Sponsors',
    url: 'sponsors/explore',
  },
  starstruck: {
    name: 'Starstruck',
    unit: 'stars on one repository',
    goals: [16, 128, 512, 4096],
    hint: 'Earn stars on a single repository you created. Give people a working demo, a clear README, and a quick way to try it out.',
  },
  'galaxy-brain': {
    name: 'Galaxy Brain',
    unit: 'accepted answers',
    goals: [2, 8, 16, 32],
    hint: 'Answer questions in GitHub Discussions. The author or a maintainer must mark your answer as accepted. Look for an unanswered question you can reproduce.',
    action: 'Find unanswered discussions',
    url: 'search?q=is%3Aopen+is%3Aunanswered+comments%3A0+in%3Atitle+how&type=discussions',
  },
  'finishing-touch': {
    name: 'Finishing Touch',
    unit: 'Improve GitHub’s interface',
    goals: [1, 4, 16, 32],
    hint: 'This achievement recognizes merged contributions to GitHub’s own UI quality. Public eligibility is unclear. UI fixes in other repositories may not qualify.',
  },
}

// Keep unavailable achievements out of the set of goals for a new profile.
function archived(name, status, hint, url = guideUrl) {
  return { name, status, hint, unit: status, goals: [1], url, action: 'Read about this badge' }
}
export const archive = {
  'arctic-code-vault-contributor': archived(
    'Arctic Code Vault Contributor',
    'Retired',
    'GitHub recognized contributors to repositories preserved in the Arctic Code Vault snapshot on February 2, 2020. The snapshot is closed.',
    'https://archiveprogram.github.com/',
  ),
  'mars-2020-contributor': archived(
    'Mars 2020 Contributor',
    'Retired',
    'Awarded to people who contributed to specific versions of the open-source projects used by NASA’s Ingenuity helicopter. The eligibility window has closed.',
    'https://docs.github.com/en/account-and-profile/reference/profile-reference#list-of-qualifying-repositories-for-mars-2020-helicopter-contributor-achievement',
  ),
  'heart-on-your-sleeve': archived(
    'Heart On Your Sleeve',
    'Disabled',
    'GitHub tested this achievement for adding a heart reaction. It is disabled, so reacting today won’t unlock it.',
    guideUrl + '#disabled',
  ),
  'open-sourcerer': archived(
    'Open Sourcerer',
    'Disabled',
    'This experiment recognized merged pull requests across multiple public repositories. It is currently disabled.',
    guideUrl + '#disabled',
  ),
  'proxima-pioneer': archived(
    'Proxima Pioneer',
    'Staff only',
    'Recognized GitHub staff who helped build the first proof of concept for Proxima. Public contributions do not qualify.',
    guideUrl + '#internal',
  ),
  'proxima-staffshipper': archived(
    'Proxima Staffshipper',
    'Staff only',
    'GitHub awarded this internal achievement to staff who shipped the Proxima Staffship instance.',
    guideUrl + '#internal',
  ),
  'proxima-staffuser': archived(
    'Proxima Staffuser',
    'Staff only',
    'Recognized GitHub employees whose teams onboarded to Proxima. It was part of the internal rollout.',
    guideUrl + '#internal',
  ),
}

export const highlights = [
  ['Developer Program Member', 'For registered developers building apps with the GitHub API.'],
  ['Pro', 'Shows an active GitHub Pro plan.'],
  [
    'Security Bug Bounty Hunter',
    'Recognizes participants credited by GitHub’s security bounty program.',
  ],
  ['GitHub Campus Expert', 'For members of the GitHub Campus Experts program.'],
  ['Security advisory credit', 'Recognizes a contribution to an accepted security advisory.'],
]
