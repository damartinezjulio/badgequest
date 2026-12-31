"""Run against a local BadgeQuest server. Set DEMO_DIR to record the swipe flow."""

import os
import shutil

from playwright.sync_api import expect, sync_playwright

url = os.getenv("BASE_URL", "http://127.0.0.1:4173") + "/?user=damartinezjulio"
demo = os.getenv("DEMO_DIR")
viewport = {"width": 416, "height": 884}
errors = []


def capture_errors(page):
    page.on("pageerror", lambda err: errors.append(str(err)))


def swipe(session, x, y, dx, dy):
    for i in range(11):
        session.send(
            "Input.dispatchTouchEvent",
            {
                "type": "touchStart" if i == 0 else "touchMove",
                "touchPoints": [{"x": x + i * dx / 10, "y": y + i * dy / 10}],
            },
        )
    session.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})


with sync_playwright() as p:
    b = p.chromium.launch(executable_path=shutil.which("chromium"))
    # Warm the local server caches so the clip focuses on UI interactions.
    warmup = b.new_page()
    warmup.goto(url, wait_until="networkidle")
    warmup.close()
    context = b.new_context(
        viewport=viewport,
        has_touch=True,
        is_mobile=True,
        **({"record_video_dir": demo, "record_video_size": viewport} if demo else {}),
    )
    page = context.new_page()
    capture_errors(page)
    session = context.new_cdp_session(page)
    at = page.locator
    page.goto(url, wait_until="networkidle")

    def pause(ms=930):
        page.wait_for_timeout(ms if demo else 410)

    pause(1250)
    for tab in (1, 2):
        swipe(session, 280, 600, -132, 0)
        expect(at("[aria-pressed=true]")).to_have_attribute("data-filter", str(tab))
        pause()
    at('.card[data-key="starstruck"]').tap()
    expect(at("#modal-title")).to_have_text("Starstruck")
    pause(1350)
    swipe(session, 210, 480, 0, -122)
    expect(at("#modal-title")).to_have_text("Galaxy Brain")
    pause(1400)
    swipe(session, 210, 480, 0, 122)
    expect(at("#modal-title")).to_have_text("Starstruck")
    pause(780)
    at(".close").tap()
    expect(at("#modal")).not_to_be_visible()
    pause(500)
    at('[data-filter="0"]').tap()
    pause(950)
    at("#theme").tap()
    pause()
    at("#theme").tap()
    pause(900)
    context.close()
    if demo:
        print("Recording", page.video.path())
    page = b.new_page(reduced_motion="reduce")
    capture_errors(page)
    page.goto(url, wait_until="networkidle")
    at = page.locator
    at(".card").first.click()
    expect(at("#modal-title")).to_have_text("Pull Shark")
    page.keyboard.press("ArrowDown")
    expect(at("#modal-title")).to_have_text("Pair Extraordinaire")
    at('[aria-label="Previous badge"]').click()
    expect(at("#modal-title")).to_have_text("Pull Shark")
    page.keyboard.press("Escape")
    expect(at(".card").first).to_be_focused()
    at('[data-filter="1"]').click()
    assert page.evaluate("document.getAnimations().length") == 0
    assert not errors, errors
    b.close()
    print("Touch, keyboard and reduced motion checks passed.")
