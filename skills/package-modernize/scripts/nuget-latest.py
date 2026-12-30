"""Latest listed stable version of each NuGet id with its publish date and age, from the registration index.

Usage: python nuget-latest.py ID [ID ...]   (exit 1 when an id is not on nuget.org or has no listed stable version, 2 with no id or when nuget.org gave no answer)
Flags a version younger than three days (the install cooldown: use the previous one, printed beside it), and shows
whether the version carries a vulnerability or a deprecation. Reads the registration index, not the flat container,
which also lists unlisted versions (FSharp.Core 11.0.100 on 2026-09-27). First used on CachingServiceWithAOPSupport,
2026-09-27, where it caught NUnit 5.0.0 published that day (L-081 `nuget-latest-cooldown`).
"""
import datetime
import gzip
import http.client
import json
import sys
import urllib.request


def fetch(url):
    raw = urllib.request.urlopen(url, timeout=60).read()
    try:
        raw = gzip.decompress(raw)
    except OSError:
        pass
    return json.loads(raw)


def main():
    ids = sys.argv[1:]
    if not ids or any(a in ("-h", "--help") for a in ids):
        print(__doc__.strip())
        return 0 if ids else 2
    today = datetime.date.today()
    status = 0
    for pid in ids:
        try:
            index = fetch("https://api.nuget.org/v3/registration5-gz-semver2/%s/index.json" % pid.lower())
            pages = [page.get("items") or fetch(page["@id"])["items"] for page in index["items"]]
        except (OSError, http.client.HTTPException, ValueError, KeyError, TypeError) as e:   # HTTPError and URLError are OSErrors; the last two: JSON that is no index
            if getattr(e, "code", None) == 404:
                print("%-45s not on nuget.org (HTTP 404): check the id before installing it" % pid)
                status = 1
            else:
                print("%-45s NOT READ, nuget.org gave no answer (%s)" % (pid, e))
                status = status or 2
            continue
        rows, others = [], []
        for items in pages:
            for it in items:
                c = it["catalogEntry"]
                if "-" in c["version"] or not c.get("listed", True):
                    others.append(c["version"] + ("" if c.get("listed", True) else " unlisted"))
                    continue
                rows.append((c["published"][:10], c["version"], bool(c.get("vulnerabilities")), c.get("deprecation") is not None))
        if not rows:
            print("%-45s no listed stable version (last of %d others: %s)" % (pid, len(others), others[-1] if others else "none"))
            status = 1
            continue
        rows.sort(key=lambda r: [int(x) if x.isdigit() else x for x in r[1].replace("+", ".").split(".")])
        pub, ver, vuln, dep = rows[-1]
        age = (today - datetime.date.fromisoformat(pub)).days
        flag = "  COOLDOWN (<3 days)" if age < 3 else ""
        prev = rows[-2][1] + " " + rows[-2][0] if len(rows) > 1 else ""
        print("%-45s %-12s %s  age %4dd vuln=%s deprecated=%s  prev %s%s" % (pid, ver, pub, age, vuln, dep, prev, flag))
    return status


sys.exit(main())
