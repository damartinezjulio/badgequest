"""Optional owner-only bootstrap for a private, read-only GitHub App."""

import json
import os
import re
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import urlsplit

import requests

PERMISSIONS = {"contents": "read", "pull_requests": "read", "discussions": "read"}


@dataclass(frozen=True, repr=False)
class AppKeys:
    client_id: str
    client_secret: str
    slug: str

    @property
    def install(self):
        return "https://github.com/apps/" + self.slug + "/installations/new"


def settings():
    origin = os.getenv("BADGEQUEST_ORIGIN", "").rstrip("/")
    parsed = urlsplit(origin)
    if origin and (
        not parsed.hostname
        or parsed.username
        or parsed.path
        or parsed.query
        or parsed.fragment
        or (
            parsed.scheme != "https"
            and not (
                parsed.scheme == "http"
                and parsed.hostname in ("localhost", "127.0.0.1")
            )
        )
    ):
        raise ValueError("Set BADGEQUEST_ORIGIN to the HTTPS origin of the app.")
    file = Path(
        os.getenv(
            "BADGEQUEST_APP_FILE", str(Path.home() / ".config/badgequest/github.json")
        )
    )
    return {
        "ORIGIN": origin,
        "SETUP_OWNER": os.getenv("BADGEQUEST_SETUP_OWNER", ""),
        "APP_FILE": file,
        "APP_KEYS": read_keys(origin, file),
    }


def read_keys(origin, file):
    if not origin:
        return None
    if all(
        os.getenv("GITHUB_APP_" + name)
        for name in ("CLIENT_ID", "CLIENT_SECRET", "SLUG")
    ):
        return AppKeys(
            *(
                os.environ["GITHUB_APP_" + name]
                for name in ("CLIENT_ID", "CLIENT_SECRET", "SLUG")
            )
        )
    if file.exists():
        data = json.loads(file.read_text())
        if data["origin"] == origin:
            return AppKeys(**data["keys"])
    return None


def manifest(origin):
    return {
        "name": "BadgeQuest-" + os.urandom(4).hex(),
        "url": origin + "/",
        "redirect_url": origin + "/api/auth/registered",
        "callback_urls": [origin + "/api/auth/callback"],
        "setup_url": origin + "/?connect=installed",
        "public": False,
        "hook_attributes": {"url": origin + "/", "active": False},
        "default_events": [],
        "default_permissions": PERMISSIONS,
        "request_oauth_on_install": False,
    }


def register(code, config):
    if not re.fullmatch(r"[a-zA-Z0-9_-]{8,256}", code):
        raise ValueError("Invalid registration response")
    res = requests.post(
        "https://api.github.com/app-manifests/" + code + "/conversions",
        headers={"Accept": "application/vnd.github+json"},
        timeout=(4, 10),
        allow_redirects=False,
    )
    res.raise_for_status()
    data = res.json()
    allowed = {**PERMISSIONS, "metadata": "read"}
    if (
        data["owner"]["login"].lower() != config["SETUP_OWNER"].lower()
        or not all(data["permissions"].get(k) == v for k, v in PERMISSIONS.items())
        or any(allowed.get(k) != v for k, v in data["permissions"].items())
        or not re.fullmatch("[a-z0-9-]+", data["slug"])
    ):
        raise ValueError("Unexpected app owner or permissions")
    # The manifest response also includes a PEM and webhook secret. Neither is needed.
    keys = AppKeys(data["client_id"], data["client_secret"], data["slug"])
    file = config["APP_FILE"]
    file.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    with os.fdopen(
        os.open(file, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600), "w"
    ) as out:
        json.dump({"origin": config["ORIGIN"], "keys": vars(keys)}, out)
    config["APP_KEYS"] = keys
    return keys
