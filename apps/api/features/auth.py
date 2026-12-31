"""Server-side GitHub App sessions. Run one threaded worker per instance."""

import re
import secrets
import time
from dataclasses import dataclass, field
from threading import RLock
from urllib.parse import urlencode

import requests
from cachetools import TTLCache
from flask import Blueprint, abort, current_app, jsonify, redirect, request
from oauthlib.oauth2 import OAuth2Error
from requests_oauthlib import OAuth2Session

from . import registration
from .private import Scan, counts

auth = Blueprint("auth", __name__, url_prefix="/api/auth")
AUTHORIZE = "https://github.com/login/oauth/authorize"
TOKEN = "https://github.com/login/oauth/access_token"
LIFETIME = 60 * 60
flows = TTLCache(maxsize=128, ttl=600)
sessions = TTLCache(maxsize=256, ttl=LIFETIME)
lock = RLock()


@dataclass(repr=False)
class Account:
    login: str
    token: str
    until: float
    scan: Scan = field(default_factory=Scan)


def cookie(name):
    return ("__Host-" if secure() else "") + "bq-" + name


def secure():
    return current_app.config["ORIGIN"].startswith("https://")


def set_cookie(response, name, value, age):
    response.set_cookie(
        cookie(name),
        value,
        max_age=age,
        secure=secure(),
        httponly=True,
        samesite="Lax",
        path="/",
    )


def active():
    with lock:
        account = sessions.get(request.cookies.get(cookie("session")))
        if account and account.until > time.monotonic():
            return account
    return None


def check_origin():
    # Browsers cannot send the custom header cross-origin without an allowed preflight.
    if (
        request.headers.get("Origin") != current_app.config["ORIGIN"]
        or request.headers.get("X-BadgeQuest") != "1"
    ):
        abort(403)


@auth.before_request
def protect():
    if request.method == "POST":
        check_origin()


@auth.get("/session")
def session():
    account = active()
    keys = current_app.config["APP_KEYS"]
    return jsonify(
        login=account.login if account else None,
        expiresIn=max(0, int(account.until - time.monotonic())) if account else None,
        install=keys.install if keys else None,
        canSetup=bool(
            not keys
            and current_app.config["SETUP_OWNER"]
            and current_app.config["ORIGIN"]
        ),
    )


@auth.post("/start")
def start():
    config = current_app.config
    keys = config["APP_KEYS"]
    state = secrets.token_urlsafe(32)
    oauth = None
    if keys:
        oauth = OAuth2Session(
            keys.client_id,
            redirect_uri=config["ORIGIN"] + "/api/auth/callback",
            state=state,
            pkce="S256",
        )
        oauth.max_redirects = 0
        url, _ = oauth.authorization_url(AUTHORIZE)
        response = jsonify(url=url)
    elif config["SETUP_OWNER"] and config["ORIGIN"]:
        response = jsonify(
            url="https://github.com/settings/apps/new?" + urlencode({"state": state}),
            manifest=registration.manifest(config["ORIGIN"]),
        )
    else:
        abort(503)
    browser = secrets.token_urlsafe(32)
    with lock:
        flows[browser] = (state, oauth)
    set_cookie(response, "flow", browser, 600)
    return response


def consume():
    with lock:
        flow = flows.pop(request.cookies.get(cookie("flow")), None)
    state = request.args.get("state", "")
    if not flow or not state.isascii() or not secrets.compare_digest(state, flow[0]):
        raise ValueError("Expired flow")
    return flow[1], request.args.get("code", "")


@auth.get("/registered")
def registered():
    config = current_app.config
    try:
        oauth, code = consume()
        if oauth or config["APP_KEYS"] or not config["SETUP_OWNER"]:
            raise ValueError("Setup unavailable")
        keys = registration.register(code, config)
        response = redirect(keys.install, 303)
    except (ValueError, TypeError, KeyError, OSError, requests.RequestException):
        response = redirect("/?connect=setup-error", 303)
    set_cookie(response, "flow", "", 0)
    return response


def exchange(oauth, code):
    keys = current_app.config["APP_KEYS"]
    if not oauth or not keys or not code:
        raise ValueError("Missing authorization")
    token = oauth.fetch_token(
        TOKEN,
        code=code,
        client_secret=keys.client_secret,
        include_client_id=True,
        headers={"Accept": "application/json"},
        timeout=(4, 10),
    )
    # Bind the session to GitHub's authenticated identity, never a username from the browser.
    user = oauth.get(
        "https://api.github.com/user", timeout=(4, 8), allow_redirects=False
    )
    user.raise_for_status()
    login = user.json()["login"]
    if not re.fullmatch("[a-zA-Z0-9-]{1,39}", login):
        raise ValueError("Unexpected username")
    ttl = min(int(token.get("expires_in", LIFETIME)), LIFETIME)
    return Account(login, token["access_token"], time.monotonic() + ttl), ttl


@auth.get("/callback")
def callback():
    try:
        account, ttl = exchange(*consume())
        sid = secrets.token_urlsafe(32)
        with lock:
            sessions.pop(request.cookies.get(cookie("session")), None)
            sessions[sid] = account
        response = redirect("/?" + urlencode({"user": account.login}), 303)
        set_cookie(response, "session", sid, ttl)
    except (ValueError, KeyError, TypeError, OAuth2Error, requests.RequestException):
        response = redirect("/?connect=error", 303)
    set_cookie(response, "flow", "", 0)
    return response


@auth.post("/logout")
def sign_out():
    with lock:
        sessions.pop(request.cookies.get(cookie("session")), None)
        flows.pop(request.cookies.get(cookie("flow")), None)
    response = jsonify(ok=True)
    set_cookie(response, "session", "", 0)
    set_cookie(response, "flow", "", 0)
    return response


@auth.post("/<any(counts,pairs):resource>")
def progress(resource):
    account = active()
    if not account:
        return jsonify(error="Sign in again to view contributions."), 401
    try:
        result = (
            counts(account) if resource == "counts" else account.scan.advance(account)
        )
        if active() is not account:
            return jsonify(error="Session ended."), 401
        return jsonify(result)
    except requests.HTTPError as error:
        if error.response.status_code == 401:
            with lock:
                sessions.pop(request.cookies.get(cookie("session")), None)
            return jsonify(error="GitHub authorization expired."), 401
    except (requests.RequestException, KeyError, ValueError, TypeError):
        pass
    return jsonify(error="GitHub could not verify these contributions."), 503
