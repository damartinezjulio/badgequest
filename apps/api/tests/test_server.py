import pytest
import requests

from apps.api import app as bq
from apps.api import github
from apps.api.features.profiles import parse_profile

HTML = """
<span class="p-nickname">Sample</span><span class="p-name">Alex &amp; Co</span>
<img class="avatar-user" src="https://avatars.githubusercontent.com/u/123?v=4">
<summary class="achievement-card"><img alt="Achievement: Pull Shark"
src="https://github.githubassets.com/assets/pull-shark-gold-90985540b385.png"></summary>
<img alt="Achievement: Quickdraw" src="/quickdraw-default--light-medium-5450fadcbe37.png">
"""


@pytest.fixture
def client():
    bq.profile.cache_clear()
    bq.metric.cache_clear()
    return bq.app.test_client()


def test_profile_and_duplicate_badges():
    data = parse_profile(HTML * 2, "sample")
    assert data["name"] == "Alex & Co"
    assert data["avatar"] == "123"
    assert len(data["badges"]) == 2
    assert data["badges"]["pull-shark"]["level"] == "gold"
    assert data["badges"]["quickdraw"]["level"] == "default"


def test_private_and_unexpected_html():
    assert parse_profile('<span class="p-nickname">a</span>', "a")["badges"] == {}
    with pytest.raises(bq.LookupFailure):
        parse_profile(HTML, "wrong")
    with pytest.raises(bq.LookupFailure):
        parse_profile(
            '<span class="p-nickname">a</span><summary class="achievement-card">?</summary>',
            "a",
        )


def test_cache_and_normalization(client, monkeypatch):
    calls = []

    def request(url):
        calls.append(url)
        return type("Response", (), {"text": HTML})

    monkeypatch.setattr(github, "fetch", request)
    monkeypatch.setattr(bq.time, "time", lambda: 6000)
    for user in ["@sample", "SaMpLe"]:
        assert (
            client.get("/api/profile", query_string={"user": user}).json["login"]
            == "Sample"
        )
    assert calls == ["https://github.com/sample?tab=achievements"]


def test_invalid(client):
    for val in ["", "bad/name", "-a", "a" * 40, "a--b", "https://example.org"]:
        assert client.get("/api/profile", query_string={"user": val}).status_code == 400
    assert client.get("/art/not-an-asset").status_code == 404


def test_missing(client, monkeypatch):
    def missing(*a, **kw):
        response = requests.Response()
        response.status_code = 404
        response.raise_for_status()

    monkeypatch.setattr(github, "fetch", missing)
    assert client.get("/api/profile?user=nobody").status_code == 404


def test_secondary_search_can_fail_independently(client, monkeypatch):
    def request(url, params):
        if "issues" in url:
            raise requests.Timeout()
        return type(
            "Response",
            (),
            {"json": lambda: {"items": [{"stargazers_count": 9, "name": "repo"}]}},
        )

    monkeypatch.setattr(github, "fetch", request)
    assert client.get("/api/progress/alex").json == {
        "stars": {"repo": "repo", "count": 9},
        "merges": None,
    }
