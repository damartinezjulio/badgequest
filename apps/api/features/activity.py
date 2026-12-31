"""On-demand, bounded public evidence for collaboration and discussion badges."""

import json
import re
from concurrent.futures import ThreadPoolExecutor, wait
from functools import lru_cache

import requests
from bs4 import BeautifulSoup

from .. import github

CHECKS = ThreadPoolExecutor(max_workers=4)
LIMIT = 24
REPO = r"[\w.-]+/[\w.-]+"
TRAILER = re.compile(
    r"^Co-authored-by:\s*[^<>\n]+<([^<>\s]+@[^<>\s]+)>\s*$",
    re.IGNORECASE | re.MULTILINE,
)


def coauthored(user, item):
    emails = [email.lower() for email in TRAILER.findall(item["commit"]["message"])]
    if not emails:
        return False
    if (item.get("author") or {}).get("login", "").lower() == user:
        primary = item["commit"]["author"]["email"].lower()
        return any(email != primary for email in emails)
    # Only attribute a secondary author when the GitHub noreply address matches.
    return any(
        re.fullmatch(
            r"(?:\d+\+)?" + re.escape(user) + r"@users\.noreply\.github\.com", email
        )
        for email in emails
    )


def commits(user):
    found = {}
    partial = False
    queries = [
        f'author:{user} "Co-authored-by"',
        f'"Co-authored-by" "{user}@users.noreply.github.com"',
    ]
    for query in queries:
        result = github.fetch(
            "https://api.github.com/search/commits",
            params={"q": query, "per_page": LIMIT},
        ).json()
        partial |= result.get("incomplete_results", False) or result[
            "total_count"
        ] > len(result["items"])
        for item in result["items"]:
            repo, sha = item["repository"]["full_name"], item["sha"]
            if (
                re.fullmatch(REPO, repo)
                and re.fullmatch(r"[0-9a-f]{40}", sha)
                and coauthored(user, item)
            ):
                found[(repo, sha)] = None
    return list(found)[:LIMIT], partial or len(found) > LIMIT


def merged_pulls(user, commit):
    repo, sha = commit
    rows = github.fetch(
        f"https://api.github.com/repos/{repo}/commits/{sha}/pulls"
    ).json()
    if not isinstance(rows, list):
        raise TypeError("No pull request list")
    return {
        f"/{repo}/pull/{int(row['number'])}"
        for row in rows
        if row.get("merged_at")
        and row["base"]["repo"]["full_name"].lower() == repo.lower()
    }


def discussions(user):
    page = github.fetch(
        "https://github.com/search",
        params={"q": f"is:answered commenter:{user}", "type": "discussions"},
    )
    soup = BeautifulSoup(page.text, "html.parser")
    script = soup.select_one('script[data-target="react-app.embeddedData"]')
    if not script or not script.string:
        raise ValueError("Discussion search unavailable")
    payload = json.loads(script.string)["payload"]
    data = payload.get("blackbirdSearchRoute", payload)
    if data["type"] != "discussions" or data.get("errors") or data.get("warnings"):
        raise ValueError("Unsupported search")
    paths = {
        item["url"]
        for item in data["results"]
        if re.fullmatch("/" + REPO + r"/discussions/\d+", item["url"])
    }
    return sorted(paths)[:LIMIT], data["result_count"] > min(len(paths), LIMIT)


def accepted_answer(user, path):
    soup = BeautifulSoup(github.fetch("https://github.com" + path).text, "html.parser")
    # Replies nested under the selected answer have their own author links.
    author = soup.select_one(".timeline-chosen-answer a.author")
    if not author:
        raise ValueError("Accepted answer unavailable")
    return {path} if author.get("href", "").lower() == "/" + user else set()


SOURCES = {
    "pair-extraordinaire": (commits, merged_pulls),
    "galaxy-brain": (discussions, accepted_answer),
}


@lru_cache(maxsize=256)
def activity(user, badge, bucket):
    search, verify = SOURCES[badge]
    candidates, partial = search(user)
    if not candidates:
        return {"links": [], "count": 0, "partial": partial}
    jobs = [CHECKS.submit(verify, user, item) for item in candidates]
    done, pending = wait(jobs, timeout=7)
    for job in pending:
        job.cancel()
    links = set()
    successes = 0
    for job in done:
        try:
            links.update(job.result())
            successes += 1
        except (requests.RequestException, KeyError, TypeError, ValueError):
            continue
    if not successes:
        raise ValueError("Activity checks failed")
    return {
        "links": sorted(links),
        "count": len(links),
        "partial": partial or successes < len(jobs),
    }
