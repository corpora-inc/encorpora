"""Runs JavaScript in a Safari tab on an iPad or iPhone joined by USB, for the device lane of the interface check.

    python ios.py            one line of JSON in, one line of JSON out, until the input ends

    {"op": "attach", "want": "http://host:4801", "udid": "..."}    the newest tab of that origin, on that device
    {"op": "eval", "expr": "1 + 1"}                  as a person's own gesture, so a focus brings the keyboard up
    -> {"ok": true, "value": 2}   or   {"ok": false, "error": "..."}

Needs pymobiledevice3 (its own Python runs this file), the device paired and unlocked, and Web Inspector switched on
(Settings > Apps > Safari > Advanced). Only one inspector can be joined to a device at a time.
"""
import asyncio
import json
import sys
import uuid

from pymobiledevice3.lockdown import create_using_usbmux
from pymobiledevice3.services.web_protocol.inspector_session import InspectorSession
from pymobiledevice3.services.web_protocol.session_protocol import SessionProtocol
from pymobiledevice3.services.webinspector import WebinspectorService


def _first_target(self, response):
    # Safari hands every command to a target of the page; the first one named is the page's own.
    info = response.get("params", {}).get("targetInfo")
    if info and self.target_id is None:
        self.set_target_id(info["targetId"])


InspectorSession._target_created = _first_target


class Tab:
    def __init__(self):
        self.inspector = None
        self.session = None

    async def close(self):
        if self.inspector is not None:
            try:
                await self.inspector.close()
            except Exception:
                pass
        self.inspector = None
        self.session = None

    async def attach(self, want, udid=None):
        await self.close()
        # The device asked for, and no other that happens to be joined.
        lockdown = create_using_usbmux(serial=udid) if udid else create_using_usbmux()
        if asyncio.iscoroutine(lockdown):
            lockdown = await lockdown
        self.inspector = WebinspectorService(lockdown=lockdown)
        try:
            await self.inspector.connect(5.0)
        except TypeError:
            # A later pymobiledevice3 takes no time to wait.
            await self.inspector.connect()
        pages = await self.inspector.get_open_application_pages(timeout=5.0)
        # A tab of the lane's own origin: another tab that only mentions it is not taken. What else is open is nobody's business here.
        origin = want.rstrip("/")
        mine = [p for p in pages if (p.page.web_url or "") == origin or (p.page.web_url or "").startswith(origin + "/")]
        if not mine:
            raise RuntimeError("no tab shows " + origin + " (" + str(len(pages)) + " other pages are open)")
        page = mine[-1]
        protocol = SessionProtocol(self.inspector, str(uuid.uuid4()).upper(), page.application, page.page, method_prefix="")
        self.session = await InspectorSession.create(protocol, wait_target=False)
        for _ in range(800):
            if self.session.target_id:
                return page.page.web_url
            await asyncio.sleep(0.01)
        raise RuntimeError("the tab gave no target: is Web Inspector on, and is no other inspector joined?")

    async def evaluate(self, expr):
        if self.session is None:
            raise RuntimeError("attach first")
        reply = await self.session.send_and_receive({
            "method": "Runtime.evaluate",
            "params": {"expression": expr, "returnByValue": True, "emulateUserGesture": True, "awaitPromise": False},
        })
        if isinstance(reply, int) and hasattr(self.session, "wait_for_response"):
            reply = await self.session.wait_for_response(reply)
        inner = json.loads(reply["params"]["message"])
        if "error" in inner:
            raise RuntimeError(json.dumps(inner["error"])[:800])
        result = inner["result"]
        if result.get("wasThrown"):
            raise RuntimeError("thrown in the page: " + str(result["result"].get("description", result["result"]))[:800])
        return result["result"].get("value")


async def main():
    tab = Tab()
    loop = asyncio.get_running_loop()
    try:
        while True:
            line = await loop.run_in_executor(None, sys.stdin.readline)
            if not line:
                break
            try:
                ask = json.loads(line)
                if ask["op"] == "attach":
                    out = {"ok": True, "value": await asyncio.wait_for(tab.attach(ask["want"], ask.get("udid")), 20)}
                elif ask["op"] == "eval":
                    out = {"ok": True, "value": await asyncio.wait_for(tab.evaluate(ask["expr"]), 20)}
                else:
                    out = {"ok": False, "error": "no such op: " + str(ask.get("op"))}
            except Exception as e:  # said to the caller, which decides
                out = {"ok": False, "error": (type(e).__name__ + ": " + str(e))[:1500]}
            sys.stdout.write(json.dumps(out, default=str) + "\n")
            sys.stdout.flush()
    finally:
        await tab.close()


asyncio.run(main())
