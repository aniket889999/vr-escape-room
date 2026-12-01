"""
End-to-end smoke test: boots the game in headless Chrome, plays through every puzzle
using the same ray-picking path a real player uses, and asserts the player escapes.

  pip install playwright && playwright install chromium
  python -m http.server 8080            # from the project root, in another terminal
  python tests/e2e_playthrough.py http://localhost:8080
"""
import sys, math, asyncio
from playwright.async_api import async_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8080"
SHOTS = sys.argv[2] if len(sys.argv) > 2 else None
EXE = sys.argv[3] if len(sys.argv) > 3 else None

AIM_JS = """
([prompt, stand, idx]) => {
  const E = window.__escape;
  const entries = [...E.interactions.entries].filter(e => {
    const p = typeof e.prompt === 'function' ? e.prompt() : e.prompt;
    return p === prompt;
  });
  if (!entries.length) return 'no-entry:' + prompt;
  const e = entries[idx || 0];
  const target = new (E.camera.position.constructor)();
  e.object.getWorldPosition(target);
  E.player.rig.position.set(stand[0], 0, stand[1]);
  const eyeY = 1.6;
  const dx = target.x - stand[0], dz = target.z - stand[1], dy = target.y - eyeY;
  E.player.yaw = Math.atan2(-dx, -dz);
  E.player.pitch = Math.atan2(dy, Math.hypot(dx, dz));
  return 'ok';
}
"""

async def main():
    async with async_playwright() as p:
        args = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]
        browser = await p.chromium.launch(executable_path=EXE, args=args) if EXE else await p.chromium.launch(args=args)
        page = await browser.new_page(viewport={"width": 1280, "height": 720})
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        await page.goto(URL)
        await page.wait_for_function("window.__escape !== undefined", timeout=30000)
        await page.wait_for_timeout(800)
        if SHOTS: await page.screenshot(path=f"{SHOTS}/01-start.png")
        await page.click("#btn-start")
        await page.wait_for_timeout(600)
        if SHOTS: await page.screenshot(path=f"{SHOTS}/02-dark-room.png")

        # Keyboard movement: hold W, the player should move forward (-z)
        z0 = await page.evaluate("window.__escape.player.rig.position.z")
        await page.keyboard.down("KeyW"); await page.wait_for_timeout(500); await page.keyboard.up("KeyW")
        z1 = await page.evaluate("window.__escape.player.rig.position.z")
        assert z1 < z0 - 0.1, f"W did not move forward ({z0} -> {z1})"
        await page.keyboard.down("KeyD"); await page.wait_for_timeout(400); await page.keyboard.up("KeyD")
        x1 = await page.evaluate("window.__escape.player.rig.position.x")
        assert x1 > 0.08, f"D did not strafe right ({x1})"
        print("movement ok", z0, z1, x1)

        async def use(prompt, stand, idx=0, wait=900):
            r = await page.evaluate(AIM_JS, [prompt, stand, idx])
            assert r == "ok", r
            await page.wait_for_timeout(120)
            got = await page.evaluate("(() => { const e = window.__escape.pickFromCamera(); if (!e) return null; return typeof e.prompt === 'function' ? e.prompt() : e.prompt; })()")
            assert got == prompt, f"aimed at '{prompt}' but ray picked '{got}'"
            await page.keyboard.press("KeyE")
            await page.wait_for_timeout(150)
            # animations run on game time; on slow (software GL) machines wait for them to finish
            await page.wait_for_function("window.__escape.room.anims.length === 0", timeout=30000)
            await page.wait_for_timeout(min(wait, 300))

        # Locked door first (should refuse)
        await use("Try door", [0, -2.8], wait=300)
        st = await page.evaluate("window.__escape.room.state.doorOpen")
        assert not st

        await use("Read note", [2.4, 0.3])
        await use("Open drawer", [2.3, 0.6])
        await use("Take fuse", [2.3, 0.75])
        if SHOTS: await page.screenshot(path=f"{SHOTS}/03-fuse.png")
        await use("Insert fuse", [-3.0, 1.6])
        await use("Pull lever", [-3.0, 1.4], wait=2600)
        s = await page.evaluate("window.__escape.room.state")
        assert s["powered"], "power did not come on"
        if SHOTS:
            await page.evaluate("(() => { const E = window.__escape; E.player.rig.position.set(0,0,1.4); E.player.yaw = Math.PI; E.player.pitch = 0.05; })()")
            await page.wait_for_timeout(300)
            await page.screenshot(path=f"{SHOTS}/04-painting-lit.png")

        order = await page.evaluate("window.__escape.room.secret.order")
        # one deliberate mistake to test reset
        wrong = [c for c in ["red", "green", "blue", "yellow"] if c != order[0]][0]
        await use(f"Press {wrong} button", [0, 2.35], wait=700)
        assert await page.evaluate("window.__escape.room.state.seqIndex") == 0
        for c in order:
            await use(f"Press {c} button", [0, 2.35], wait=500)
        await page.wait_for_function("window.__escape.room.anims.length === 0", timeout=30000)
        assert await page.evaluate("window.__escape.room.state.colorsSolved")
        print("colour puzzle ok", order)

        code = await page.evaluate("window.__escape.room.secret.code")
        for d in code:
            await use(f"Press {d}", [-2.25, -2.8], wait=200)
        await use("Enter code", [-2.25, -2.8], wait=1700)
        assert await page.evaluate("window.__escape.room.state.safeOpen"), "safe did not open"
        if SHOTS: await page.screenshot(path=f"{SHOTS}/05-safe-open.png")
        print("safe ok", code)
        await use("Take key", [-2.3, -2.9])
        await use("Unlock door", [0, -2.8], wait=1800)
        if SHOTS: await page.screenshot(path=f"{SHOTS}/06-door-open.png")
        # walk out with W
        await page.evaluate("(() => { const E = window.__escape; E.player.rig.position.set(0,0,-3); E.player.yaw = 0; E.player.pitch = 0; })()")
        await page.keyboard.down("KeyW"); await page.wait_for_function("window.__escape.game.state === 'ended'", timeout=20000); await page.keyboard.up("KeyW")
        await page.wait_for_timeout(400)
        state = await page.evaluate("window.__escape.game.state")
        if SHOTS: await page.screenshot(path=f"{SHOTS}/07-escaped.png")
        assert state == "ended", f"expected ended, got {state}"
        assert await page.evaluate("window.__escape.room.state.escaped")
        real_errors = [e for e in errors if "pointer" not in e.lower() and "favicon" not in e.lower()]
        print("console errors:", real_errors)
        assert not real_errors, real_errors
        print("PASS: full playthrough escaped")
        await browser.close()

asyncio.run(main())
