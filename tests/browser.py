import argparse
import json
from pathlib import Path

from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument(
    "path", type=Path, nargs="?", default=Path("dist/TransitBraid.html")
)
parser.add_argument("--channel")
parser.add_argument("--screens", type=Path)
args = parser.parse_args()
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel=args.channel)
    page = browser.new_page(offline=True, viewport={"width": 1400, "height": 950})
    page.set_default_timeout(16000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on(
        "request",
        lambda req: errors.append(req.url) if req.url.startswith("http") else None,
    )
    page.goto(args.path.resolve().as_uri())
    loc = page.locator
    for width in (1400, 1024, 820, 320, 390):
        page.set_viewport_size({"width": width, "height": 844})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (
            width
        )
        if args.screens and width in (1400, 390):
            args.screens.mkdir(exist_ok=True, parents=True)
            img = "preview.png" if width == 1400 else "mobile.png"
            page.screenshot(path=args.screens / img, full_page=True)
    assert loc("#now").inner_text() == "12"
    assert loc("#pre").inner_text() == "4" and loc("#best").inner_text() == "3"

    def download(sel):
        with page.expect_download() as d:
            page.click(sel)
        return d.value.path().read_bytes()

    assert len(download("#csv").decode().splitlines()) == 13
    base = json.loads(download("#export"))
    page.click("#cell-10-8")
    assert "576" in loc("#read").inner_text()
    page.click("#yes")
    assert loc("#now").inner_text() == "6"
    branch = json.loads(download("#export"))
    assert branch["adaptive"] == base["adaptive"]["yes"]
    page.click("#lost")
    assert loc("#now").inner_text() == "6"
    page.click("#undo")
    assert json.loads(download("#export")) == branch
    page.click("#no")
    page.click("#lost")
    assert loc("#yes").is_disabled()
    page.click("#example")
    page.click("#limits button:nth-child(4)")
    assert loc("#best").inner_text() == "2"
    page.click("#edit")
    page.fill("#slots", "100,1")
    page.click("#apply")
    assert loc("#problem").inner_text() and loc("#settings").is_visible()
    page.fill("#a", "0")
    page.fill("#b", "10")
    page.fill("#n0", "1")
    page.fill("#n1", "2")
    page.fill("#uncertain", "0")
    page.fill("#slots", "15, 5")
    page.click("#apply")
    assert loc("#now").inner_text() == "2"
    page.click("#no")
    assert loc("#now").inner_text() == "1" and loc("#no").is_disabled()
    page.set_viewport_size({"width": 1360, "height": 860})
    page.click("#example")
    page.click("#help")
    assert loc("#info").is_visible()
    assert not errors, errors
    browser.close()
    print("PASS offline desktop, mobile, interactions and exports")
