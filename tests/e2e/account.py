"""Exercise the private UI with mocked accounts. Never contact GitHub."""

import json
import os
import shutil
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright

origin = os.getenv("BASE_URL", "http://127.0.0.1:4173")
install = "https://github.com/apps/demo/installations/new"
account = {"login": "demo", "install": install, "expiresIn": 3600}
pages = []


def respond(route):
    url = urlsplit(route.request.url)
    part = url.path.split("/")[-1]
    if part == "profile":
        login = parse_qs(url.query)["user"][0]
        route.fulfill(
            json={"login": login, "badges": {"pull-shark": {"level": "default"}}}
        )
    elif part == "session":
        route.fulfill(json=account)
    elif part == "counts":
        assert account["login"] and route.request.method == "POST"
        route.fulfill(
            json={
                "login": "demo",
                "answers": 1,
                "year": 1567,
                "merges": 11,
                "privateRepos": 5,
            }
        )
    elif part == "pairs":
        pages.append(part)
        route.fulfill(
            json={
                "login": "demo",
                "count": len(pages),
                "checked": len(pages) * 5,
                "total": 10,
                "private": 3,
                "incomplete": 0,
                "done": len(pages) == 2,
            }
        )
    elif part == "logout":
        account.update(login=None, install=None, canSetup=True)
        route.fulfill(json={"ok": True})
    elif part == "start":
        route.fulfill(
            json={
                "url": "https://github.com/settings/apps/new?state=test",
                "manifest": {"public": False},
            }
        )
    else:
        route.fulfill(json={"merges": {"count": 3}})


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=shutil.which("chromium"))
    page = browser.new_page(
        reduced_motion="reduce", permissions=["clipboard-read", "clipboard-write"]
    )
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.route("**/art/*", lambda route: route.abort())
    page.route("**/api/**", respond)
    page.route("https://github.com/**", lambda route: route.fulfill(body="Mock GitHub"))
    page.goto(origin + "/?user=demo")
    at = page.locator
    panel = at("#personal-stats")
    pull = at('[data-key="pull-shark"]')
    answer = at('[data-key="galaxy-brain"]')
    expect(panel).to_contain_text("1,567")
    expect(pull).to_contain_text("11 / 16")
    expect(answer).to_contain_text("1 / 2")
    for width in [320, 375, 390, 561, 760, 1280]:
        page.set_viewport_size({"width": width, "height": 880})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (
            width
        )
    answer.click()
    expect(at(".activity")).to_contain_text("GitHub total")
    page.keyboard.press("Escape")
    scan = at(".pair-scan button")
    scan.click()
    expect(panel).to_contain_text("5 of 10")
    scan.click()
    expect(scan).to_have_text("Resume scan")
    scan.click()
    expect(panel).to_contain_text("10 of 10")
    expect(scan).to_be_hidden()
    assert len(pages) == 2
    at("#share").click()
    expect(at("#toast")).to_have_text("Profile link copied")
    assert page.evaluate("navigator.clipboard.readText()") == origin + "/?user=demo"
    at("#user").fill("guest")
    at("#search button").click()
    expect(at(".identity")).to_contain_text("@guest")
    expect(panel).to_be_hidden()
    expect(panel).to_be_empty()
    expect(pull).to_contain_text("3 / 16")
    expect(answer).not_to_contain_text("1 / 2")
    page.go_back()
    expect(panel).to_contain_text("1,567")
    at("#account").click()
    at("#logout").click()
    expect(at("#account")).to_have_accessible_name("Sign in with GitHub")
    expect(panel).to_be_hidden()
    expect(pull).to_contain_text("3 / 16")
    at("#account").click()
    with page.expect_request("https://github.com/settings/apps/new?state=test") as sent:
        at("#connect-github").click()
    assert sent.value.method == "POST"
    assert json.loads(parse_qs(sent.value.post_data)["manifest"][0]) == {
        "public": False
    }
    assert not errors, errors
    browser.close()
    print("Account, private progress, public sharing, logout and setup passed")
