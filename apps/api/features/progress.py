from functools import lru_cache

from .. import github


@lru_cache(maxsize=1000)
def metric(user, kind, bucket):
    if kind == "stars":
        data = github.fetch(
            "https://api.github.com/search/repositories",
            params={"q": f"user:{user} fork:false", "sort": "stars", "per_page": 1},
        ).json()
        if data.get("incomplete_results"):
            return None
        if not data["items"]:
            return {"count": 0, "repo": None}
        repo = data["items"][0]
        return {"count": repo["stargazers_count"], "repo": repo["name"]}
    data = github.fetch(
        "https://api.github.com/search/issues",
        params={"q": f"author:{user} is:pr is:merged is:public", "per_page": 1},
    ).json()
    return None if data.get("incomplete_results") else {"count": data["total_count"]}
