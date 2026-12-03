#!/usr/bin/env python3
"""Gera a versão autossuficiente do ConValor a partir de app.html."""
import argparse
import base64
import json
import os
import pathlib
import re

ROOT = pathlib.Path(__file__).parent
SUPABASE_BUNDLE = "node_modules/@supabase/supabase-js/dist/umd/supabase.js"
FFLATE_BUNDLE = "node_modules/fflate/umd/index.js"


def origin(value):
    cleaned = value.rstrip("/")
    https_origin = r"https://[a-zA-Z0-9.-]+(?::[0-9]{1,5})?"
    local_origin = r"http://(?:localhost|127\.0\.0\.1)(?::[0-9]{1,5})?"
    if not re.fullmatch(f"(?:{https_origin}|{local_origin})", cleaned):
        raise argparse.ArgumentTypeError("Informe uma origem HTTPS, ou HTTP para desenvolvimento local.")
    return cleaned


def public_key(value):
    if re.fullmatch(r"sb_publishable_[A-Za-z0-9_-]+", value):
        return value
    if re.fullmatch(r"[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+", value):
        encoded = value.split(".")[1]
        try:
            payload = json.loads(base64.urlsafe_b64decode(encoded + "=" * (-len(encoded) % 4)))
        except (ValueError, UnicodeError):
            payload = {}
        if isinstance(payload, dict) and payload.get("role") == "anon":
            return value
    raise argparse.ArgumentTypeError("Use a chave pública publishable ou anon do Supabase.")


def ai_origin(value):
    if not re.fullmatch(r"https?://[A-Za-z0-9.\-]+(:[0-9]+)?", value):
        raise argparse.ArgumentTypeError("Informe a origem HTTP(S) do servidor de IA.")
    return value


def inline_script(match):
    path = match.group(1)
    script = (ROOT / path).read_text(encoding="utf-8")
    if path == SUPABASE_BUNDLE:
        npm = ROOT / "node_modules"
        licenses = [
            npm / "@supabase/supabase-js/LICENSE",
            npm / "@supabase/phoenix/LICENSE.md",
            npm / "iceberg-js/LICENSE",
            npm / "tslib/LICENSE.txt",
        ]
        notices = "\n\n".join(dict.fromkeys(license_file.read_text(encoding="utf-8").strip() for license_file in licenses))
        script = "/* Licenças das bibliotecas do SDK Supabase\n" + notices + "\n*/\n" + script
    if path == FFLATE_BUNDLE:
        license_notice = (ROOT / "node_modules/fflate/LICENSE").read_text(encoding="utf-8").strip()
        script = "/* Licença fflate\n" + license_notice + "\n*/\n" + script
    script = re.sub(r"(?m)^//# sourceMappingURL=.*$", "", script)
    script = script.replace("</script", r"<\/script")
    return "<script>\n" + script + "\n</script>"


def build(args):
    html = (ROOT / "app.html").read_text(encoding="utf-8")
    if args.ai_origin:
        origins = " ".join(args.ai_origin)
        html = html.replace("http://localhost:8787;", f"http://localhost:8787 {origins};", 1)
    if args.supabase_url:
        url = args.supabase_url
        socket = re.sub(r"^http(s?)://", r"ws\1://", url)
        html = html.replace('name="convalor-supabase-url" content=""', f'name="convalor-supabase-url" content="{url}"', 1)
        html = html.replace('name="convalor-supabase-key" content=""', f'name="convalor-supabase-key" content="{args.supabase_key}"', 1)
        html = html.replace("img-src 'self' data:;", f"img-src 'self' data: blob: {url};", 1)
        html = html.replace("http://localhost:8787", f"{url} {socket} http://localhost:8787", 1)

    def stylesheet(match):
        css = (ROOT / match.group(1)).read_text(encoding="utf-8")
        return "<style>\n" + css + "\n</style>"

    def image_data(match):
        encoded = base64.b64encode((ROOT / match.group(1)).read_bytes()).decode()
        return f'src="data:image/webp;base64,{encoded}"'

    html = re.sub(r'<link rel="stylesheet" href="([^"]+)">', stylesheet, html)
    html = re.sub(r'<script src="([^"]+)"></script>', inline_script, html)
    return re.sub(r'src="(assets/img/[^"]+)"', image_data, html)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--ai-origin", action="append", type=ai_origin, default=[])
    parser.add_argument("--supabase-url", type=origin, default=os.environ.get("CONVALOR_SUPABASE_URL"))
    parser.add_argument("--supabase-key", type=public_key, default=os.environ.get("CONVALOR_SUPABASE_PUBLISHABLE_KEY"))
    parser.add_argument("--publish", action="store_true", help="Atualiza também o index.html da raiz usado pelo GitHub Pages.")
    args = parser.parse_args()
    if bool(args.supabase_url) != bool(args.supabase_key):
        parser.error("Informe a URL e a chave pública do Supabase juntas.")
    try:
        result = build(args)
    except FileNotFoundError as error:
        parser.exit(1, f"Arquivo necessário ao build indisponível: {error.filename}. Instale as dependências com npm ci.\n")
    (ROOT / "dist").mkdir(exist_ok=True)
    (ROOT / "dist/index.html").write_text(result, encoding="utf-8")
    (ROOT / "dist/convalor.html").write_text(result, encoding="utf-8")
    if args.publish:
        (ROOT / "index.html").write_text(result, encoding="utf-8")
    print("ConValor gerado em dist/index.html" + (" e index.html." if args.publish else "."))
