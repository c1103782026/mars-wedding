# /// script
# requires-python = ">=3.14"
# dependencies = [
#     "pillow==13.0.0",
# ]
# ///
"""更新页面内的头像、场景预览和音乐前奏。运行 uv run scripts/embed_media.py，需要 ffmpeg。"""

import base64
import hashlib
import io
import re
import subprocess
import tempfile
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
PAGE = ROOT / "index.html"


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
    page = PAGE.read_text()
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
    PAGE.write_text(re.sub(r"(assets/(?:js/[^\s\"?]+\.js|css/style\.css))\?v=[a-f0-9]+", version, page))


if __name__ == "__main__":
    refresh()
