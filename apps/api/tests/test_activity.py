import json
from types import SimpleNamespace

import pytest
import requests

from apps.api import app as server
from apps.api import github
from apps.api.features.activity import activity


@pytest.fixture
def client():
    activity.cache_clear()
    return server.app.test_client()


def test_count_merged_pr_once_and_exclude_unmerged_or_unrelated(client, monkeypatch):
    def commit(digit, login, email):
        return {
            "repository": {"full_name": "org/project"},
            "sha": digit * 40,
            "author": {"login": login},
            "commit": {
                "author": {"email": "main@example.org"},
                "message": f"Feature\n\nCo-authored-by: Someone <{email}>",
            },
        }

    commits = [
        commit("1", "Alex", "other@example.org"),
        commit("2", "other", "123+alex@users.noreply.github.com"),
        commit("3", "other", "notalex@users.noreply.github.com"),
        commit("4", "alex", "main@example.org"),
    ]
    looked_up = []

    def fetch(url, **kwargs):
        if "search/commits" in url:
            return SimpleNamespace(json=lambda: {"items": commits, "total_count": 4})
        looked_up.append(url.split("/")[-2])
        base = {"repo": {"full_name": "org/project"}}
        return SimpleNamespace(
            json=lambda: [
                {"number": 8, "merged_at": "2025", "base": base},
                {"number": 9, "merged_at": None, "base": base},
            ]
        )

    monkeypatch.setattr(github, "fetch", fetch)
    result = client.get("/api/activity/Alex/pair-extraordinaire").json
    assert result == {"count": 1, "links": ["/org/project/pull/8"], "partial": False}
    assert sorted(looked_up) == ["1" * 40, "2" * 40]


def test_answers_only_count_selected_author_and_report_partial_results(
    client, monkeypatch
):
    def fetch(url, **kwargs):
        if url.endswith("search"):
            rows = [{"url": f"/org/project/discussions/{n}"} for n in range(1, 4)]
            data = json.dumps(
                {
                    "payload": {
                        "blackbirdSearchRoute": {
                            "type": "discussions",
                            "result_count": 3,
                            "results": rows,
                        }
                    }
                }
            )
            return SimpleNamespace(
                text=f'<script data-target="react-app.embeddedData">{data}</script>'
            )
        if url.endswith("/3"):
            raise requests.Timeout()
        author = "Alex" if url.endswith("/2") else "Other"
        return SimpleNamespace(
            text=f'<div class="timeline-chosen-answer"><a class="author" href="/{author}"></a><a class="author" href="/Alex"></a></div>'
        )

    monkeypatch.setattr(github, "fetch", fetch)
    assert client.get("/api/activity/alex/galaxy-brain").json == {
        "count": 1,
        "links": ["/org/project/discussions/2"],
        "partial": True,
    }


def test_bad_source_does_not_report_zero(client, monkeypatch):
    monkeypatch.setattr(
        github, "fetch", lambda *a, **kw: SimpleNamespace(text="Sign in")
    )
    assert client.get("/api/activity/alex/galaxy-brain").status_code == 503
    assert client.get("/api/activity/!invalid/galaxy-brain").status_code == 400
    assert client.get("/api/activity/alex/other").status_code == 400
