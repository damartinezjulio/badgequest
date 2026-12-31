"""Unauthenticated public GitHub requests with finite timeouts."""

import requests

HEADERS = {"User-Agent": "BadgeQuest/1.0 (public achievement viewer)"}


def fetch(url, **kwargs):
    r = requests.get(url, timeout=(4, 8), headers=HEADERS, **kwargs)
    r.raise_for_status()
    return r
