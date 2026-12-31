"""Exercise WebGL, zoom, reduced motion and the no-WebGL path in Chromium."""

import os
import shutil

from playwright.sync_api import expect, sync_playwright

URL = os.getenv("BASE_URL", "http://127.0.0.1:4173")
errors = []


def visit(browser, no_webgl=False, **options):
    page = browser.new_page(**options)
    if no_webgl:
        # Disabling WebGL on the page does not disable worker contexts in Chromium.
        def intercept(route):
            response = route.fetch()
            route.fulfill(
                response=response,
                body="OffscreenCanvas.prototype.getContext = () => null;\n"
                + response.text(),
            )

        page.route("**/static/medal.worker-*.js", intercept)
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.route("**/api/**", lambda route: route.abort())
    page.goto(URL, wait_until="networkidle")
    return page


def verify_motion(page):
    search = page.locator("#search")
    box = search.bounding_box()
    transform = page.locator("#emblem").evaluate("el => el.style.transform")
    page.wait_for_function(
        "old => document.querySelector('#emblem').style.transform !== old",
        arg=transform,
    )
    assert search.bounding_box() == box


with sync_playwright() as p:
    options = {"executable_path": shutil.which("chromium")}
    browser = p.chromium.launch(**options)
    page = visit(browser, reduced_motion="reduce")
    poster = page.locator("#emblem img")
    canvas = page.locator("#emblem canvas")
    expect(poster).to_be_visible()
    assert page.evaluate(
        "performance.getEntriesByType('resource').every(r=> !r.name.includes('/medal.worker-'))"
    )
    page.emulate_media(reduced_motion="no-preference")
    expect(canvas).to_be_visible(timeout=20000)
    verify_motion(page)
    page.mouse.move(990, 185)
    initial = canvas.evaluate("el=>el.width")
    session = page.context.new_cdp_session(page)
    session.send("Emulation.setPageScaleFactor", {"pageScaleFactor": 2})
    page.wait_for_function(
        "w=>document.querySelector('#emblem canvas').width>w", arg=initial
    )
    page.emulate_media(reduced_motion="reduce")
    expect(poster).to_be_visible()
    expect(canvas).to_be_hidden()
    assert page.locator("#emblem").evaluate("el=>el.style.transform") == ""
    browser.close()

    browser = p.chromium.launch(**options, args=["--disable-webgl"])
    page = visit(browser, no_webgl=True, viewport={"width": 390, "height": 844})
    expect(page.locator("#emblem img")).to_be_visible()
    expect(page.locator("#emblem canvas")).to_be_hidden()
    verify_motion(page)
    browser.close()
    assert not errors, errors
    print("Hero motion, zoom, reduced motion and mobile fallback passed.")
