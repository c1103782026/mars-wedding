# /// script
# requires-python = ">=3.14"
# dependencies = [
#     "pillow==13.0.0",
# ]
# ///
"""从同一模板生成两场请柬和内嵌媒体。运行 uv run scripts/embed_media.py，需要 ffmpeg、Node.js。"""

import base64
import hashlib
import html
import io
import json
import re
import subprocess
import tempfile
from pathlib import Path
from string import Template

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
TEMPLATE = ROOT / "scripts/invitation.html"
PAGE_SLUGS = {"wedding": "", "homecoming": "bride"}
SITE = "https://c1103782026.github.io/mars-wedding/"


def jpeg(name, size, quality):
    with Image.open(ROOT / "assets/img" / name) as picture:
        picture.thumbnail((size, size), Image.Resampling.LANCZOS)
        content = io.BytesIO()
        picture.save(content, "JPEG", quality=quality, optimize=True)
    return "data:image/jpeg;base64," + base64.b64encode(content.getvalue()).decode("ascii")


def replace(text, pattern, replacement, expected=1):
    updated, count = re.subn(pattern, replacement, text)
    if count != expected:
        raise ValueError(f"页面标记数量不符 {pattern} ({count})")
    return updated


def refresh():
    config_path = ROOT / "assets/js/config.js"
    config = config_path.read_text()
    source = re.search(r"musicFile: '([^']+)'", config)[1]
    stream = re.search(r"musicStreamFile: '([^'?]+)", config)[1]
    page = TEMPLATE.read_text()
    for name, size in (("groom.jpg", 144), ("bride.jpg", 144), ("groom_framed.jpg", 180), ("bride_framed.jpg", 180)):
        marker = f'data-img="{name}"'
        page = replace(page, r'<img (?:src="[^"]+" )?' + re.escape(marker),
                       f'<img src="{jpeg(name, size, 78)}" {marker}')
    for name in ("town.jpg", "wedding.jpg"):
        marker = f'data-bg="{name}"'
        pattern = re.escape(marker) + r'(?: data-preview="[^"]*")?'
        page = replace(page, pattern, f'{marker} data-preview="{jpeg(name, 64, 40)}"', page.count(marker))
    with tempfile.TemporaryDirectory() as tmp:
        clip = Path(tmp) / "opening.mp3"
        subprocess.run([
            "ffmpeg", "-nostdin", "-v", "error", "-i", str(ROOT / stream),
            "-t", "10.15", "-af", "afade=t=out:st=10.04:d=0.11", "-ac", "1", "-ar", "22050",
            "-c:a", "libmp3lame", "-b:a", "24k", "-map_metadata", "-1", str(clip)
        ], check=True)
        audio = base64.b64encode(clip.read_bytes()).decode("ascii")
    page = replace(page, r'<script id="musicOpening"[^>]*>[^<]*</script>',
                   f'<script id="musicOpening" type="application/octet-stream" data-track="{source}">{audio}</script>')
    stream_version = hashlib.sha256((ROOT / stream).read_bytes()).hexdigest()[:8]
    config = replace(config, r"musicStreamFile: '[^']+'", f"musicStreamFile: '{stream}?v={stream_version}'")
    config_path.write_text(config)
    def version(match):
        asset = match[1]
        return asset + "?v=" + hashlib.sha256((ROOT / asset).read_bytes()).hexdigest()[:8]
    page = re.sub(r'(assets/(?:js/[\w-]+\.js|css/style\.css))(?=")', version, page)
    events = json.loads(subprocess.check_output(
        ["node", "-p", "JSON.stringify(require('./assets/js/config.js'))"], cwd=ROOT, text=True
    ))
    template = Template(page)
    for event_id, slug in PAGE_SLUGS.items():
        fields = dict(events[event_id])
        fields["spacedName"] = " ".join(fields["eventName"])
        fields["shareUrl"] = SITE + slug
        values = {key: html.escape(value) for key, value in fields.items() if isinstance(value, str)}
        invitation = template.substitute(values)
        # GitHub Pages 直接用 /bride 提供 bride.html，两条回门宴入口共用同一份内容。
        (ROOT / f"{slug or 'index'}.html").write_text(invitation)
        if event_id == "homecoming":
            (ROOT / "huimen.html").write_text(invitation)


if __name__ == "__main__":
    refresh()
