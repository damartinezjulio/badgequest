"""Optional live smoke test. Start the server before running this."""

import os
import shutil

from playwright.sync_api import expect, sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=shutil.which("chromium"))
    context = browser.new_context(permissions=["clipboard-read", "clipboard-write"])
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(
        os.getenv("BASE_URL", "http://127.0.0.1:4173") + "/?user=damartinezjulio",
        wait_until="networkidle",
    )
    at = page.locator
    expect(at(".identity")).to_contain_text("@damartinezjulio")
    expect(at('.card[data-key="pull-shark"]')).to_contain_text("Gold")
    for width in [320, 390, 430, 540, 759, 768, 1024, 1400]:
        page.set_viewport_size({"width": width, "height": 840})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (
            width
        )
    total = at(".stats b").inner_text()
    at('[data-filter="3"]').click()
    expect(at(".card")).to_have_count(7)
    expect(at(".stats b")).to_have_text(total)
    for img in at("#grid .badge").all():
        img.evaluate("el => el.decode()")
        assert not img.get_attribute("src").endswith("star.svg")
    at('[data-key="proxima-pioneer"]').click()
    expect(at("#modal")).to_contain_text("Staff only")
    at("#back").click()
    expect(at(".guideRow")).to_have_count(15)
    at(".programs summary").click()
    expect(at(".programs dt")).to_have_count(5)
    page.keyboard.press("Escape")
    at('[data-filter="0"]').click()
    page.route(
        "**/api/activity/*/pair-extraordinaire",
        lambda route: route.fulfill(
            json={"count": 1, "links": ["/org/project/pull/8"], "partial": True}
        ),
    )
    at('.card[data-key="pair-extraordinaire"]').click()
    expect(at(".activity")).to_contain_text("partial check")
    at(".personal summary").click()
    at("#total").fill("31")
    at(".personal [type=submit]").click()
    expect(at(".activity")).to_contain_text("17 more for Gold")
    page.reload(wait_until="networkidle")
    expect(at('.card[data-key="pair-extraordinaire"]')).to_contain_text("31 / 48")
    at('.card[data-key="pair-extraordinaire"]').click()
    at(".personal summary").click()
    at("[data-reset]").click()
    expect(at(".activity")).to_contain_text("24+ / 48")
    page.keyboard.press("Escape")
    at("#share").click()
    assert page.evaluate("navigator.clipboard.readText()").endswith(
        "?user=damartinezjulio"
    )
    at('[data-filter="2"]').click()
    expect(at(".earned")).to_have_count(0)
    at('[data-key="starstruck"]').click()
    expect(at("#modal")).to_contain_text("16")
    at("#back").click()
    at('.guideRow[data-key="galaxy-brain"]').click()
    expect(at("#modal")).to_contain_text("Find unanswered discussions")
    page.keyboard.press("Escape")
    at('[data-filter="1"]').click()
    expect(at(".locked")).to_have_count(0)
    at("#sort").select_option(label="Name A–Z")
    titles = at("#grid strong").all_text_contents()
    assert titles == sorted(titles, key=str.lower)
    at("#theme").click()
    at("#user").fill("bad/name")
    at("#user").press("Enter")
    expect(at("#error")).to_contain_text("username")
    at("#user").fill("@octocat")
    at("#user").press("Enter")
    expect(at(".identity")).to_contain_text("@octocat", timeout=16000)
    page.wait_for_load_state("networkidle")
    for img in at("#grid .badge").all():
        img.evaluate("el => el.decode()")
        assert not img.get_attribute("src").endswith("star.svg")
    page.reload(wait_until="networkidle")
    expect(at("html")).to_have_attribute("data-theme", "light")
    expect(at(".identity")).to_contain_text("@octocat")
    page.go_back()
    expect(at(".identity")).to_contain_text("@damartinezjulio")
    assert not errors, errors
    browser.close()
    print("Browser smoke test passed")
