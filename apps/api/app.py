"""BadgeQuest. Public profile lookup and optional, private GitHub App sessions."""

import os
import re
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from threading import BoundedSemaphore

import requests
from flask import Flask, Response, abort, jsonify, request, send_from_directory

from .features.activity import SOURCES, activity
from .features.artwork import artwork
from .features.auth import auth
from .features.profiles import LookupFailure, profile
from .features.progress import metric
from .features.registration import settings

WEB = Path(__file__).resolve().parents[1] / "web" / "dist"
app = Flask(__name__, static_folder=WEB / "static")
app.config.update(settings())
app.register_blueprint(auth)
DEFAULT = os.getenv("DEFAULT_USER", "damartinezjulio")
USER = re.compile(r"[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?")
POOL = ThreadPoolExecutor(max_workers=6)
LOOKUPS = BoundedSemaphore(8)


@app.get("/")
def index():
    return send_from_directory(WEB, "index.html")


@app.get("/api/profile")
def lookup():
    user = request.args.get("user", DEFAULT).strip().removeprefix("@").lower()
    if not USER.fullmatch(user) or "--" in user:
        return jsonify(error="Enter a GitHub username, like octocat."), 400
    if not LOOKUPS.acquire(blocking=False):
        return jsonify(error="Too many lookups. Please try again shortly."), 429
    try:
        result = profile(user, int(time.time() // 300))
        return jsonify(result)
    except requests.HTTPError as e:
        if e.response.status_code == 404:
            return jsonify(
                error="No public profile found. Check the spelling and try again."
            ), 404
    except LookupFailure as e:
        return jsonify(error=str(e)), 422
    except requests.RequestException:
        pass
    finally:
        LOOKUPS.release()
    return jsonify(
        error="GitHub is unavailable or limiting requests. Please try again shortly."
    ), 503


@app.get("/api/progress/<user>")
def progress(user):
    if not USER.fullmatch(user) or "--" in user:
        abort(400)
    # These secondary searches have tighter limits. Don't block badge rendering on them.
    if not LOOKUPS.acquire(blocking=False):
        abort(429)
    try:
        jobs = {
            key: POOL.submit(metric, user.lower(), key, int(time.time() // 900))
            for key in ("stars", "merges")
        }
        data = {}
        for key, job in jobs.items():
            try:
                data[key] = job.result(timeout=10)
            except (requests.RequestException, TimeoutError, ValueError, KeyError):
                data[key] = None
        return jsonify(data)
    finally:
        LOOKUPS.release()


@app.get("/api/activity/<user>/<badge>")
def check_activity(user, badge):
    if badge not in SOURCES or not USER.fullmatch(user) or "--" in user:
        abort(400)
    if not LOOKUPS.acquire(blocking=False):
        abort(429)
    try:
        return jsonify(activity(user.lower(), badge, int(time.time() // 900)))
    except (requests.RequestException, KeyError, TypeError, ValueError):
        return jsonify(error="Public activity could not be verified."), 503
    finally:
        LOOKUPS.release()


@app.get("/art/<asset>")
def image(asset):
    try:
        raw, mime = artwork(asset)
    except ValueError:
        abort(404)
    except requests.RequestException:
        abort(502)
    return Response(
        raw, mimetype=mime, headers={"Cache-Control": "public, max-age=86400"}
    )


@app.after_request
def headers(r):
    r.headers["Content-Security-Policy"] = (
        "default-src 'self'; object-src 'none'; "
        "frame-ancestors 'none'; base-uri 'none'; form-action 'self' https://github.com"
    )
    if request.blueprint == "auth":
        r.headers["Cache-Control"] = "private, no-store"
        r.headers["Referrer-Policy"] = "no-referrer"
        r.vary.add("Cookie")
    if request.endpoint == "static" and r.status_code == 200:
        # Only content-hashed Vite outputs can safely skip revalidation for a year.
        if re.fullmatch(r"/static/[\w.-]+-[\w-]{8}\.(js|css)", request.path):
            r.headers["Cache-Control"] = "public, max-age=31536000, immutable"
        else:
            r.headers["Cache-Control"] = "public, max-age=3600"
    r.headers["X-Content-Type-Options"] = "nosniff"
    return r


if __name__ == "__main__":
    app.run(port=int(os.getenv("PORT", "4173")))
