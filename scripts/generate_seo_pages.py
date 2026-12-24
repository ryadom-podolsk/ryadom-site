#!/usr/bin/env python3
"""Build preview SEO pages from active public places. Does not modify the source database."""
import html
import json
import os
import re
import urllib.parse
import urllib.request
from pathlib import Path

BASE_URL = os.environ["SITE_BASE_URL"].rstrip("/")
SUPABASE_URL = os.environ["SUPABASE_URL"].rstrip("/")
SUPABASE_KEY = os.environ["SUPABASE_PUBLISHABLE_KEY"]
OUT = Path(os.environ.get("SEO_OUTPUT_DIR", "seo-preview"))
OUT.mkdir(parents=True, exist_ok=True)

if urllib.parse.urlparse(BASE_URL).scheme != "https":
    raise SystemExit("SITE_BASE_URL must use HTTPS")
if urllib.parse.urlparse(SUPABASE_URL).scheme != "https":
    raise SystemExit("SUPABASE_URL must use HTTPS")

GROUPS = {
    "avto": ("Автомобили", ["Автосервис"]),
    "medicina": ("Медицина", ["Больница", "Детская поликлиника", "Медицина", "Медицинский центр"]),
    "deti": ("Дети", ["Детская игровая", "Детские товары", "Детские центры", "Детский игровой центр", "Детский отдых", "Детский центр"]),
    "eda": ("Еда", ["Кафе", "Кофейня"]),
    "krasota": ("Красота", ["Салон красоты"]),
    "sport-i-otdyh": ("Спорт и отдых", ["Развлечения", "Развлечения и спорт", "Спорт", "Спорт и отдых", "Фитнес и спорт"]),
    "torgovlya": ("Торговля", ["Торговые центры"]),
}
CITIES = {"Подольск": "podolsk", "Климовск": "klimovsk"}

def esc(value):
    return html.escape(str(value or ""), quote=True)

def safe_http_url(value):
    parsed = urllib.parse.urlparse(str(value or "").strip())
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        return None
    return str(value).strip()

def page(title, description, body, canonical):
    return f"""<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{esc(title)}</title><meta name="description" content="{esc(description)}">
<link rel="canonical" href="{esc(canonical)}"><meta name="robots" content="index,follow">
<meta property="og:type" content="website"><meta property="og:title" content="{esc(title)}">
<meta property="og:description" content="{esc(description)}"><meta property="og:url" content="{esc(canonical)}">
<style>body{{margin:0;background:#f6f4fb;color:#211d2d;font:16px/1.6 -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif}}main{{max-width:760px;margin:32px auto;padding:24px;background:white;border-radius:20px}}a{{color:#6d4bd1}}.muted{{color:#777184}}</style></head>
<body><main><p><a href="{esc(BASE_URL)}/">← РЯДОМ</a></p>{body}<p class="muted">Городской справочник РЯДОМ</p></main></body></html>"""

# Read all active rows in pages; Supabase REST commonly caps a response at 1,000 rows.
places = []
page_size = 1000
offset = 0
while True:
    query = "/rest/v1/places?select=id,name,description,category,city,address,phone,website,image_url&is_active=eq.true&order=created_at.desc"
    req = urllib.request.Request(
        SUPABASE_URL + query,
        headers={
            "apikey": SUPABASE_KEY,
            "Authorization": "Bearer " + SUPABASE_KEY,
            "Accept-Profile": "public",
            "Accept": "application/json",
            "Range-Unit": "items",
            "Range": f"{offset}-{offset + page_size - 1}",
        },
    )
    with urllib.request.urlopen(req, timeout=30) as response:
        batch = json.loads(response.read().decode("utf-8"))
    if not isinstance(batch, list):
        raise SystemExit("Supabase returned an unexpected response")
    places.extend(batch)
    if len(batch) < page_size:
        break
    offset += page_size

if not places:
    raise SystemExit("No active organizations returned; refusing to publish an empty preview")

urls = [BASE_URL + "/"]
for city, city_slug in CITIES.items():
    city_places = [p for p in places if p.get("city") == city]
    city_dir = OUT / city_slug
    city_dir.mkdir(parents=True, exist_ok=True)
    for slug, (label, categories) in GROUPS.items():
        subset = [p for p in city_places if p.get("category") in categories]
        if not subset:
            continue
        cards = []
        for p in subset:
            name = esc(p.get("name"))
            addr = esc(p.get("address"))
            desc = esc(p.get("description"))
            cards.append(f"<article><h2>{name}</h2><p>{desc}</p><p>{addr}</p></article>")
        canonical = f"{BASE_URL}/seo-preview/{city_slug}/{slug}.html"
        body = f"<h1>{esc(label)} — {esc(city)}</h1><p>Организации категории «{esc(label)}» в городе {esc(city)}.</p>{''.join(cards)}"
        (city_dir / f"{slug}.html").write_text(page(f"{label} — {city} | РЯДОМ", f"{label} в городе {city}: адреса и описания организаций.", body, canonical), encoding="utf-8")
        urls.append(canonical)

for p in places:
    pid = str(p.get("id") or "")
    if not re.fullmatch(r"[0-9a-fA-F-]{36}", pid):
        continue
    city_slug = CITIES.get(p.get("city"))
    if not city_slug:
        continue
    out_dir = OUT / "organization"
    out_dir.mkdir(parents=True, exist_ok=True)
    canonical = f"{BASE_URL}/seo-preview/organization/{pid}.html"
    name = esc(p.get("name"))
    body = f"<h1>{name}</h1><p>{esc(p.get('description'))}</p><p><strong>Город:</strong> {esc(p.get('city'))}</p><p><strong>Категория:</strong> {esc(p.get('category'))}</p><p><strong>Адрес:</strong> {esc(p.get('address'))}</p>"
    if p.get("phone"):
        body += f"<p><strong>Телефон:</strong> {esc(p['phone'])}</p>"
    website = safe_http_url(p.get("website"))
    if website:
        body += f'<p><a rel="nofollow noopener" href="{esc(website)}">Сайт организации</a></p>'
    (out_dir / f"{pid}.html").write_text(page(f"{name} — {esc(p.get('city'))} | РЯДОМ", f"{name}: адрес и информация в справочнике РЯДОМ.", body, canonical), encoding="utf-8")
    urls.append(canonical)

urlset = "".join(f"<url><loc>{esc(u)}</loc></url>" for u in sorted(set(urls)))
(OUT / "sitemap-preview.xml").write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + urlset + "</urlset>\n", encoding="utf-8")
print(f"Generated {len(set(urls))-1} SEO URLs from {len(places)} active organizations.")
