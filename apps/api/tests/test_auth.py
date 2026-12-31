"""Exercise the GitHub App flow locally. No real credentials or GitHub requests."""

import json
from urllib.parse import parse_qs, urlparse

import pytest
import requests

from apps.api.app import app
from apps.api.features import auth, private, registration

ORIGIN = "https://badgequest.example"
HEADERS = {"Origin": ORIGIN, "X-BadgeQuest": "1"}
KEYS = registration.AppKeys("demo-id", "test-secret", "demo-app")


@pytest.fixture
def client(monkeypatch, tmp_path):
    auth.flows.clear()
    auth.sessions.clear()
    for key, value in {
        "ORIGIN": ORIGIN,
        "APP_KEYS": KEYS,
        "APP_FILE": tmp_path / "keys.json",
        "SETUP_OWNER": "demo",
    }.items():
        monkeypatch.setitem(app.config, key, value)
    return app.test_client()


def post(client, resource):
    return client.post("/api/auth/" + resource, base_url=ORIGIN, headers=HEADERS)


def start(client):
    response = post(client, "start")
    assert response.status_code == 200
    assert "no-store" in response.cache_control.to_header()
    cookie = response.headers["Set-Cookie"]
    assert all(
        flag in cookie for flag in ["HttpOnly", "Secure", "SameSite=Lax", "__Host-"]
    )
    assert "test-secret" not in response.text
    return response.json, parse_qs(urlparse(response.json["url"]).query)


def fake_response(request, data):
    response = requests.Response()
    response.status_code = 200
    response.request = request
    response.url = request.url
    response._content = json.dumps(data).encode()
    response.headers["Content-Type"] = "application/json"
    return response


def callback(client, params, path="callback"):
    return client.get(
        "/api/auth/" + path,
        base_url=ORIGIN,
        query_string={"state": params["state"][0], "code": "example-code"},
    )


def sign_in(client, monkeypatch):
    _, params = start(client)
    assert params["code_challenge_method"] == ["S256"]
    assert params["redirect_uri"] == [ORIGIN + "/api/auth/callback"]
    assert "scope" not in params

    def send(session, request, **kwargs):
        if request.url == auth.TOKEN:
            body = parse_qs(request.body)
            assert body["client_id"] == ["demo-id"]
            assert body["client_secret"] == ["test-secret"]
            assert body["code_verifier"]
            return fake_response(
                request,
                {
                    "access_token": "test-grant",
                    "token_type": "bearer",
                    "expires_in": 1800,
                },
            )
        assert request.url == "https://api.github.com/user"
        assert request.headers["Authorization"] == "Bearer test-grant"
        return fake_response(request, {"login": "demo"})

    monkeypatch.setattr(requests.Session, "send", send)
    signed = callback(client, params)
    assert signed.location == "/?user=demo"
    assert "test-grant" not in str(signed.headers)
    assert callback(client, params).location == "/?connect=error"


def test_sign_in_and_logout(client, monkeypatch):
    sign_in(client, monkeypatch)
    assert client.get("/api/auth/session", base_url=ORIGIN).json["login"] == "demo"
    assert post(app.test_client(), "counts").status_code == 401
    monkeypatch.setattr(
        auth, "counts", lambda user: {"login": user.login, "answers": 6}
    )
    response = post(client, "counts")
    assert response.json == {"login": "demo", "answers": 6}
    assert response.cache_control.no_store
    assert post(client, "logout").status_code == 200
    assert post(client, "counts").status_code == 401


def test_origin_and_flow_binding(client):
    assert client.post("/api/auth/start", base_url=ORIGIN).status_code == 403
    _, params = start(client)
    assert callback(app.test_client(), params).location == "/?connect=error"
    assert callback(client, {"state": ["incorrect"]}).location == "/?connect=error"


@pytest.mark.parametrize("owner,success", [("demo", True), ("other", False)])
def test_private_manifest(client, monkeypatch, owner, success):
    monkeypatch.setitem(app.config, "APP_KEYS", None)
    result, params = start(client)
    manifest = result["manifest"]
    assert not manifest["public"]
    assert set(manifest["default_permissions"].values()) == {"read"}
    assert manifest["redirect_url"] == ORIGIN + "/api/auth/registered"

    def send(session, request, **kwargs):
        return fake_response(
            request,
            {
                **vars(KEYS),
                "owner": {"login": owner},
                "pem": "discard-me",
                "permissions": registration.PERMISSIONS,
            },
        )

    monkeypatch.setattr(requests.Session, "send", send)
    response = callback(client, params, "registered")
    file = app.config["APP_FILE"]
    if success:
        assert response.location == KEYS.install
        assert "discard-me" not in file.read_text()
        assert (file.stat().st_mode & 0o777) == 0o600
        assert app.config["APP_KEYS"] == KEYS
    else:
        assert response.location == "/?connect=setup-error"
        assert not file.exists()


def test_github_totals_are_scoped_to_viewer(monkeypatch):
    def send(session, request, **kwargs):
        assert request.url == "https://api.github.com/graphql"
        assert request.headers["Authorization"] == "Bearer test-grant"
        return fake_response(
            request,
            {
                "data": {
                    "viewer": {
                        "login": "demo",
                        "merged": {"totalCount": 91},
                        "answers": {"totalCount": 3},
                        "privateRepos": {"totalCount": 4},
                        "contributionsCollection": {
                            "contributionCalendar": {"totalContributions": 212}
                        },
                    }
                }
            },
        )

    monkeypatch.setattr(requests.Session, "send", send)
    account = auth.Account("demo", "test-grant", 1000)
    assert private.counts(account) == {
        "login": "demo",
        "merges": 91,
        "answers": 3,
        "privateRepos": 4,
        "year": 212,
    }
    with pytest.raises(ValueError):
        private.counts(auth.Account("someone", "test-grant", 1000))


def test_coauthor_scan_counts_each_pr_once_and_only_returns_totals(monkeypatch):
    account = auth.Account("demo", "test-grant", 1000)
    credit = {
        "authors": {
            "totalCount": 2,
            "nodes": [{"user": {"id": "me"}}, {"user": {"id": "you"}}],
        }
    }
    pull = {
        "id": "private-id",
        "mergeCommit": credit,
        "commits": {"totalCount": 1, "nodes": [{"commit": credit}]},
        "repository": {"isPrivate": True},
    }
    other = {
        **pull,
        "id": "other",
        "mergeCommit": None,
        "commits": {"totalCount": 20, "nodes": []},
    }

    def query(account, document, variables):
        more = variables["cursor"] is None
        return {
            "login": "demo",
            "id": "me",
            "merged": {
                "nodes": [pull] if more else [pull, other],
                "totalCount": 2,
                "pageInfo": {"hasNextPage": more, "endCursor": "cursor"},
            },
        }

    monkeypatch.setattr(private, "query", query)
    assert not account.scan.advance(account)["done"]
    assert account.scan.advance(account) == {
        "count": 1,
        "private": 2,
        "checked": 2,
        "incomplete": 1,
        "total": 2,
        "login": "demo",
        "done": True,
    }
