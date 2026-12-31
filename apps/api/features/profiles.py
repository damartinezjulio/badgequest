import re
import time
from functools import lru_cache

from bs4 import BeautifulSoup

from .. import github
from .artwork import ART


class LookupFailure(Exception):
    pass


def parse_profile(html, username):
    soup = BeautifulSoup(html, "html.parser")
    nick = soup.select_one(".p-nickname")
    if not nick or nick.get_text(strip=True).lower() != username.lower():
        raise LookupFailure(
            "That page isn’t a public personal profile. Check the username."
        )
    name = soup.select_one(".p-name")
    photo = soup.select_one("img.avatar-user")
    avatar = (
        re.match(
            r"https://avatars\.githubusercontent\.com/u/(\d+)", photo.get("src", "")
        )
        if photo
        else None
    )
    badges = {}
    for img in soup.select('.achievement-card img, img[alt^="Achievement:"]'):
        filename = img.get("src", "").rsplit("/", 1)[-1]
        match = ART.fullmatch(filename)
        if match:
            key, level = match.groups()
            badges[key] = {
                "level": level,
                "art": filename,
                "name": img.get("alt", "").removeprefix("Achievement: ").strip() or key,
            }
    if soup.select_one(".achievement-card") and not badges:
        raise LookupFailure("GitHub’s badge layout has changed. Try again later.")
    return {
        "login": nick.get_text(strip=True),
        "name": name.get_text(strip=True) if name else "",
        "avatar": avatar[1] if avatar else None,
        "badges": badges,
        "checked": int(time.time()),
    }


@lru_cache(maxsize=500)
def profile(user, bucket):
    return parse_profile(
        github.fetch(f"https://github.com/{user}?tab=achievements").text, user
    )
