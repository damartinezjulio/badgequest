import re
from functools import lru_cache

from .. import github

ART = re.compile(
    r"([a-z0-9-]+?)-(default|bronze|silver|gold)(?:--[a-z-]+)?-[a-f0-9]{12}\.png"
)
DEFAULT_BADGES = {
    "pull-shark",
    "pair-extraordinaire",
    "quickdraw",
    "yolo",
    "starstruck",
    "public-sponsor",
    "galaxy-brain",
    "arctic-code-vault-contributor",
    "mars-2020-contributor",
    "heart-on-your-sleeve",
    "open-sourcerer",
}
# These images use hashed filenames in the community archive.
ARCHIVE_ART = {
    "proxima-pioneer": "proxima-pioneer-default-51cd4e4969d5.png",
    "proxima-staffshipper": "proxima-staffshipper-default-84f658288021.png",
    "proxima-staffuser": "proxima-staffuser-default-02bf6163ea31.png",
    "finishing-touch": "finishing-touch-default-764b3a996d62.png",
}


@lru_cache(maxsize=250)
def artwork(asset):
    if asset.isdigit() and len(asset) < 13:
        url = f"https://avatars.githubusercontent.com/u/{asset}?s=160"
    elif ART.fullmatch(asset):
        url = "https://github.githubassets.com/assets/" + asset
    elif asset in DEFAULT_BADGES or asset in ARCHIVE_ART:
        filename = ARCHIVE_ART.get(asset, f"{asset}-default.png")
        url = (
            "https://raw.githubusercontent.com/Schweinepriester/"
            f"github-profile-achievements/main/images/{filename}"
        )
    else:
        raise ValueError("Invalid artwork")
    r = github.fetch(url, allow_redirects=False)
    mime = r.headers.get("Content-Type", "").split(";")[0]
    if (
        mime not in ("image/png", "image/jpeg", "image/webp", "image/gif")
        or len(r.content) > 2000000
    ):
        raise ValueError("Invalid artwork")
    return r.content, mime
