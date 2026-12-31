"""Viewer-only GitHub GraphQL queries. Return aggregates, never repository names."""

from dataclasses import dataclass, field
from pathlib import Path
from threading import Lock

import requests

COUNTS = Path(__file__).with_name("counts.graphql").read_text()

# Include squash merges, where the only co-author credit may be on the merge commit.
PAIRS = Path(__file__).with_name("pairs.graphql").read_text()


def query(account, document, variables=None):
    response = requests.post(
        "https://api.github.com/graphql",
        json={"query": document, "variables": variables or {}},
        headers={
            "Authorization": "Bearer " + account.token,
            "User-Agent": "BadgeQuest",
        },
        timeout=(4, 18),
        allow_redirects=False,
    )
    response.raise_for_status()
    data = response.json()
    if data.get("errors"):
        raise ValueError("GitHub did not confirm all requested data")
    viewer = data["data"]["viewer"]
    if viewer["login"].lower() != account.login.lower():
        raise ValueError("Account has changed")
    return viewer


def counts(account):
    viewer = query(account, COUNTS)
    return {
        "login": account.login,
        "merges": viewer["merged"]["totalCount"],
        "answers": viewer["answers"]["totalCount"],
        "privateRepos": viewer["privateRepos"]["totalCount"],
        "year": viewer["contributionsCollection"]["contributionCalendar"][
            "totalContributions"
        ],
    }


def inspect_pr(pr, viewer_id):
    commits = pr["commits"]
    credits = [item["commit"]["authors"] for item in commits["nodes"]]
    if pr["mergeCommit"]:
        credits.append(pr["mergeCommit"]["authors"])
    truncated = commits["totalCount"] > len(commits["nodes"])
    for authors in credits:
        nodes = authors["nodes"]
        truncated |= authors["totalCount"] > len(nodes)
        users = {node["user"]["id"] for node in nodes if node["user"]}
        if viewer_id in users and len(users) > 1:
            return True, False
        if authors["totalCount"] > 1 and any(not node["user"] for node in nodes):
            truncated = True
    return False, truncated


@dataclass(repr=False)
class Scan:
    """One cursor per session. Each click or continuation reads at most one page."""

    lock: Lock = field(default_factory=Lock)
    cursor: str | None = None
    done: bool = False
    seen: set = field(default_factory=set)
    matches: int = 0
    private: int = 0
    incomplete: int = 0
    total: int = 0

    def advance(self, account):
        with self.lock:
            if not self.done:
                viewer = query(account, PAIRS, {"cursor": self.cursor})
                page = viewer["merged"]
                info = page["pageInfo"]
                if info["hasNextPage"] and (
                    not info["endCursor"] or info["endCursor"] == self.cursor
                ):
                    raise ValueError("Invalid pagination")
                for pr in page["nodes"]:
                    if pr["id"] in self.seen:
                        continue
                    credit, incomplete = inspect_pr(pr, viewer["id"])
                    private = pr["repository"]["isPrivate"]
                    self.seen.add(pr["id"])
                    self.matches += credit
                    self.private += private
                    self.incomplete += incomplete
                self.cursor = info["endCursor"]
                self.done = not info["hasNextPage"]
                self.total = page["totalCount"]
            return {
                "login": account.login,
                "count": self.matches,
                "private": self.private,
                "checked": len(self.seen),
                "total": self.total,
                "incomplete": self.incomplete,
                "done": self.done,
            }
