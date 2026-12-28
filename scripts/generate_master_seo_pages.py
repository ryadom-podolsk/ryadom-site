import os, json, html, urllib.parse, urllib.request, xml.etree.ElementTree as ET
from pathlib import Path

BASE = os.getenv("SITE_BASE_URL", "https://ryadomonline.ru").rstrip("/")
OUT = Path(os.getenv("SEO_OUTPUT_DIR", "seo-preview"))

def e(value):
    return html.escape(str(value or "").strip(), quote=True)

def shell(title, description, canonical, body):
    return f"""<!doctype html>
<html lang="ru"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{title}</title><meta name="description" content="{description}">
<link rel="canonical" href="{canonical}"><meta name="robots" content="index,follow">
<meta name="theme-color" content="#6d4bd1">
<style>
:root{{--ink:#252235;--muted:#777286;--purple:#7050d5;--purple-dark:#5738b7;--lav:#f3efff;--line:#ebe7f3;--paper:#fff;--bg:#f7f6fa}}
*{{box-sizing:border-box}}body{{margin:0;background:var(--bg);color:var(--ink);font:16px/1.6 Inter,Arial,sans-serif}}
a{{color:inherit}}.wrap{{max-width:1080px;margin:auto;padding:0 22px}}
header{{background:#fff;border-bottom:1px solid var(--line)}}.top{{height:72px;display:flex;align-items:center;justify-content:space-between;gap:18px}}
.brand{{font-size:23px;font-weight:850;letter-spacing:-.7px;color:var(--purple);text-decoration:none}}
.back{{color:var(--muted);text-decoration:none;font-size:14px}}.back:hover{{color:var(--purple)}}
main{{padding:38px 0 64px}}.crumb{{font-size:13px;color:var(--muted);margin-bottom:20px}}.crumb a{{text-decoration:none}}
.panel{{background:var(--paper);border:1px solid var(--line);border-radius:24px;padding:clamp(22px,4vw,42px);box-shadow:0 12px 36px rgba(39,26,75,.05)}}
.eyebrow{{display:inline-flex;background:var(--lav);color:var(--purple-dark);border-radius:999px;padding:6px 12px;font-size:13px;font-weight:700}}
h1{{font-size:clamp(30px,5vw,46px);line-height:1.12;letter-spacing:-1.3px;margin:16px 0 12px}}
.lead{{color:#514d60;font-size:18px;margin:0 0 20px}}.meta{{display:flex;gap:10px;flex-wrap:wrap;color:var(--muted);font-size:14px;margin:16px 0 24px}}
.photo{{display:block;width:100%;max-height:420px;object-fit:cover;border-radius:18px;margin:22px 0}}
.copy{{max-width:760px;color:#494558}}.note{{background:#faf9fc;border:1px solid var(--line);border-radius:14px;padding:15px 17px;color:var(--muted);font-size:13px;margin:24px 0}}
.actions{{display:flex;gap:12px;flex-wrap:wrap;margin-top:24px}}.btn{{display:inline-flex;align-items:center;justify-content:center;padding:13px 20px;border-radius:14px;background:var(--purple);color:white;text-decoration:none;font-weight:750}}.btn:hover{{background:var(--purple-dark)}}.btn-quiet{{background:var(--lav);color:var(--purple-dark)}}
footer{{padding:22px 0 34px;color:var(--muted);font-size:13px;text-align:center}}
.catalog-head{{margin-bottom:26px}}.catalog-head p{{color:var(--muted);max-width:650px}}.count{{color:var(--muted);font-size:14px}}
.grid{{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,290px),1fr));gap:16px}}
.master{{background:#fff;border:1px solid var(--line);border-radius:18px;padding:20px;text-decoration:none;transition:transform .15s,border-color .15s;display:block}}
.master:hover{{transform:translateY(-2px);border-color:#cfc2f4}}.master h2{{font-size:19px;line-height:1.3;margin:10px 0 7px}}.master p{{margin:0;color:var(--muted);font-size:14px}}.master .kind{{display:inline-block;background:var(--lav);color:var(--purple-dark);border-radius:999px;padding:4px 10px;font-size:12px;font-weight:700}}
.arrow{{display:block;color:var(--purple);font-weight:750;margin-top:14px;font-size:14px}}
@media(max-width:600px){{.top{{height:64px}}main{{padding:24px 0 44px}}.wrap{{padding:0 16px}}.panel{{border-radius:18px}}}}
</style></head><body>
<header><div class="wrap top"><a class="brand" href="{BASE}/">РЯДОМ</a><a class="back" href="{BASE}/">На главную <span aria-hidden="true">→</span></a></div></header>
{body}
<footer><div class="wrap">РЯДОМ — удобный каталог услуг и специалистов</div></footer>
</body></html>"""

def profile_page(master):
    name = e(master["name"])
    category = e(master.get("category") or "Услуги частного мастера")
    city = e(master.get("city"))
    description = e(master.get("description") or (category + (" · " + city if city else "")))
    mid = e(master["id"])
    canonical = f"{BASE}/masters/{mid}/"
    photo = master.get("image_url") or ""
    image = f'<img class="photo" src="{e(photo)}" alt="{name}" loading="lazy">' if photo.startswith("https://") else ""
    location = f'<span>📍 {city}</span>' if city else ""
    body = f"""<main class="wrap"><div class="crumb"><a href="{BASE}/">Главная</a> / <a href="{BASE}/masters/">Мастера</a> / {name}</div>
<section class="panel"><span class="eyebrow">{category}</span><h1>{name}</h1>
<p class="lead">{category}</p><div class="meta">{location}<span>Частный специалист</span></div>
{image}<div class="copy"><p>{description}</p><p>Уточните у специалиста доступность, перечень работ и стоимость.</p></div>
<div class="note">Контактные данные на этой странице не публикуются. Чтобы посмотреть доступные контакты и другие предложения, откройте каталог РЯДОМ.</div>
<div class="actions"><a class="btn" href="{BASE}/#services">Открыть каталог услуг</a><a class="btn btn-quiet" href="{BASE}/masters/">Все мастера</a></div>
</section></main>"""
    return shell(f"{name} — {category} | РЯДОМ", f"{description}. Профиль частного мастера в каталоге РЯДОМ.", canonical, body)

def main():
    query = urllib.parse.urlencode({
        "select": "id,name,description,category,city,image_url,provider_type",
        "provider_type": "eq.private_master", "is_active": "eq.true", "order": "created_at.desc"
    })
    url = os.environ["SUPABASE_URL"].rstrip("/") + "/rest/v1/places?" + query
    key = os.environ["SUPABASE_PUBLISHABLE_KEY"]
    request = urllib.request.Request(url, headers={
        "apikey": key, "Authorization": "Bearer " + key,
        "Accept": "application/json", "Accept-Profile": "public"
    })
    with urllib.request.urlopen(request, timeout=30) as response:
        rows = json.loads(response.read().decode())
    rows = [row for row in rows if row.get("id") and row.get("name") and row.get("provider_type") == "private_master"]
    if not rows:
        raise SystemExit("No public active master records; refusing empty generation")

    links = []
    for master in rows:
        master_id = str(master["id"])
        directory = OUT / "masters" / master_id
        directory.mkdir(parents=True, exist_ok=True)
        (directory / "index.html").write_text(profile_page(master), encoding="utf-8")
        name, category, city = e(master["name"]), e(master.get("category") or "Услуги частного мастера"), e(master.get("city"))
        city_line = f"<span>📍 {city}</span>" if city else ""
        links.append(f'<a class="master" href="{BASE}/masters/{e(master_id)}/"><span class="kind">{category}</span><h2>{name}</h2><p>{city_line}</p><span class="arrow">Открыть профиль →</span></a>')

    catalog_body = f"""<main class="wrap"><div class="crumb"><a href="{BASE}/">Главная</a> / Мастера</div>
<div class="catalog-head"><span class="eyebrow">Каталог специалистов</span><h1>Частные мастера</h1>
<p>Профили специалистов и услуги в каталоге РЯДОМ. Выберите мастера, чтобы посмотреть информацию о его услугах.</p>
<div class="count">Найдено профилей: {len(rows)}</div></div><section class="grid">{"".join(links)}</section>
<div class="actions"><a class="btn btn-quiet" href="{BASE}/">Вернуться на главную</a></div></main>"""
    catalog = shell("Частные мастера — каталог специалистов | РЯДОМ",
                    "Каталог частных мастеров и специалистов РЯДОМ.", f"{BASE}/masters/", catalog_body)
    directory = OUT / "masters"
    directory.mkdir(parents=True, exist_ok=True)
    (directory / "index.html").write_text(catalog, encoding="utf-8")

    namespace = "{http://www.sitemaps.org/schemas/sitemap/0.9}"
    root = ET.parse("sitemap.xml").getroot()
    known = {node.text for node in root.findall(f"{namespace}url/{namespace}loc")}
    for master in rows:
        page_url = f'{BASE}/masters/{master["id"]}/'
        if page_url not in known:
            node = ET.SubElement(root, f"{namespace}url")
            ET.SubElement(node, f"{namespace}loc").text = page_url
            ET.SubElement(node, f"{namespace}changefreq").text = "weekly"
            ET.SubElement(node, f"{namespace}priority").text = "0.6"
    ET.indent(root, space="  ")
    ET.ElementTree(root).write(OUT / "sitemap-preview.xml", encoding="utf-8", xml_declaration=True)
    print(f"Generated {len(rows)} styled public master profile pages; no phone numbers included.")

if __name__ == "__main__":
    main()
