#!/usr/bin/env python3
"""Install and launch the freshly compiled Vision Pro simulator app when a
compatible simulator runtime is available. Compilation is not launch evidence."""
import json
import os
import plistlib
import re
import subprocess
import sys
import time
from pathlib import Path


def simctl(*args, timeout=120, check=True):
    proc = subprocess.run(["xcrun", "simctl", *args], text=True,
                          stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                          timeout=timeout)
    if check and proc.returncode:
        raise RuntimeError(f"simctl {' '.join(args)} failed ({proc.returncode}):\n{proc.stdout}")
    return proc


def main():
    apps = list(Path(sys.argv[1]).glob("**/Build/Products/*/KJBVision.app"))
    if len(apps) != 1:
        raise RuntimeError(f"Expected one built KJBVision.app, found {len(apps)}")
    app = apps[0]
    with (app / "Info.plist").open("rb") as stream:
        bundle = plistlib.load(stream)["CFBundleIdentifier"]
    data = json.loads(simctl("list", "devices", "available", "-j").stdout)
    candidates = [
        (runtime, device)
        for runtime, devices in data.get("devices", {}).items()
        if "xros" in runtime.lower() or "visionos" in runtime.lower()
        for device in devices
        if device.get("isAvailable", True) and "vision pro" in device["name"].lower()
    ]
    if not candidates:
        print("::warning::No compatible Apple Vision Pro simulator is available; compiled only, launch not verified.")
        return
    # Prefer a booted Vision Pro; otherwise select the newest available runtime.
    _, device = sorted(candidates,
                       key=lambda item: (item[1]["state"] == "Booted", item[0]),
                       reverse=True)[0]
    udid = device["udid"]
    booted_here = device["state"] != "Booted"
    if booted_here:
        print(f"Booting {device['name']} ({udid})")
        simctl("boot", udid)
    try:
        simctl("bootstatus", udid, "-b", timeout=240)
        simctl("install", udid, str(app.resolve()))
        launch = simctl("launch", "--terminate-running-process", udid, bundle)
        print(launch.stdout.strip())
        match = re.search(r":\s*(\d+)\s*$", launch.stdout)
        if not match:
            raise RuntimeError("The simulator did not report an application process ID.")
        pid = int(match.group(1))
        time.sleep(8)
        try:
            os.kill(pid, 0)
        except ProcessLookupError as exc:
            raise RuntimeError("KJBVision exited immediately after launch.") from exc
        except PermissionError:
            pass  # The process exists; checking it requires additional access.
        print(f"Vision simulator smoke check: app launched and PID {pid} remained alive.")
    except Exception:
        diagnostics = simctl("spawn", udid, "log", "show", "--last", "1m",
                             "--predicate", 'process == "KJBVision"',
                             "--style", "compact", timeout=30, check=False)
        print(diagnostics.stdout[-12000:])
        raise
    finally:
        simctl("terminate", udid, bundle, check=False, timeout=15)
        if booted_here:
            simctl("shutdown", udid, check=False, timeout=30)


if __name__ == "__main__":
    main()
