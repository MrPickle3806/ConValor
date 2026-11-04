#!/usr/bin/env python3
"""Gera dist/convalor.html (arquivo único) a partir do projeto MVC: inlina CSS, scripts e a logo."""
import re, base64, pathlib, argparse
ap = argparse.ArgumentParser(); ap.add_argument("--ai-origin", action="append", default=[], help="origem do servidor de IA a liberar na CSP (ex.: https://convalor.empresa.com.br)")
args = ap.parse_args()
root = pathlib.Path(__file__).parent
h = (root / "index.html").read_text(encoding="utf-8")
for o in args.ai_origin:
    assert re.match(r"^https?://[A-Za-z0-9.\-]+(:\d+)?$", o), "origem inválida: " + o
    h = h.replace("http://localhost:8787;", "http://localhost:8787 " + o + ";", 1)
h = re.sub(r'<link rel="stylesheet" href="([^"]+)">', lambda m: "<style>\n" + (root / m.group(1)).read_text(encoding="utf-8") + "\n</style>", h)
h = re.sub(r'<script src="([^"]+)"></script>', lambda m: "<script>\n" + (root / m.group(1)).read_text(encoding="utf-8").replace("</script>", "<\\/script>") + "\n</script>", h)
h = re.sub(r'src="(assets/img/[^"]+)"', lambda m: 'src="data:image/webp;base64,' + base64.b64encode((root / m.group(1)).read_bytes()).decode() + '"', h)
(root / "dist").mkdir(exist_ok=True)
(root / "dist" / "convalor.html").write_text(h, encoding="utf-8")
print("dist/convalor.html:", round(len(h) / 1024), "KB")
