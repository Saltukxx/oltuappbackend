#!/usr/bin/env python3
"""Add oltu-ios upstream + location to oltu-platform nginx.conf (idempotent)."""
from pathlib import Path
import sys

path = Path("/opt/oltu-platform/nginx/nginx.conf")
text = path.read_text()

upstream = """
upstream oltu_ios {
    server 172.17.0.1:3010;
}
"""

location = """
    location /oltu-ios-api/ {
        limit_req zone=mobile_api_limit burst=200 nodelay;
        client_max_body_size 12m;
        proxy_pass http://oltu_ios/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_connect_timeout 60s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;
        proxy_buffering off;
    }
"""

changed = False

if "upstream oltu_ios" not in text:
    marker = "upstream oltu_mobile {"
    idx = text.find(marker)
    if idx == -1:
        sys.exit("upstream oltu_mobile not found")
    close = text.find("}\n", idx)
    insert_at = text.find("\n", close + 2)
    text = text[:insert_at] + "\n" + upstream + text[insert_at:]
    changed = True

if "location /oltu-ios-api/" in text and "client_max_body_size 12m;" not in text.split("location /oltu-ios-api/", 1)[1].split("}", 1)[0]:
    head, rest = text.split("location /oltu-ios-api/", 1)
    text = head + "location /oltu-ios-api/" + rest.replace("{", "{\n        client_max_body_size 12m;", 1)
    changed = True

if "location /oltu-ios-api/" not in text:
    marker = "    location /oltu-api/ {"
    idx = text.find(marker)
    if idx == -1:
        sys.exit("location /oltu-api/ not found")
    depth = 0
    i = idx
    insert_at = None
    while i < len(text):
        if text[i] == "{":
            depth += 1
        elif text[i] == "}":
            depth -= 1
            if depth == 0:
                insert_at = i + 1
                break
        i += 1
    if insert_at is None:
        sys.exit("could not find end of /oltu-api/ block")
    text = text[:insert_at] + "\n" + location + text[insert_at:]
    changed = True

if changed:
    path.write_text(text)
    print("patched")
else:
    print("already patched")
