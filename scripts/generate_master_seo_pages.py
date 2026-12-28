import os, json, html, urllib.parse, urllib.request, xml.etree.ElementTree as ET
from pathlib import Path
BASE=os.getenv("SITE_BASE_URL","https://ryadomonline.ru").rstrip("/")
OUT=Path(os.getenv("SEO_OUTPUT_DIR","seo-preview"))
def e(x): return html.escape(str(x or "").strip(),quote=True)
q=urllib.parse.urlencode({"select":"id,name,description,category,city,image_url,provider_type","provider_type":"eq.private_master","is_active":"eq.true","order":"created_at.desc"})
url=os.environ["SUPABASE_URL"].rstrip("/")+"/rest/v1/places?"+q
req=urllib.request.Request(url,headers={"apikey":os.environ["SUPABASE_PUBLISHABLE_KEY"],"Authorization":"Bearer "+os.environ["SUPABASE_PUBLISHABLE_KEY"],"Accept":"application/json","Accept-Profile":"public"})
with urllib.request.urlopen(req,timeout=30) as r: rows=json.loads(r.read().decode())
rows=[x for x in rows if x.get("id") and x.get("name") and x.get("provider_type")=="private_master"]
if not rows: raise SystemExit("No public active master records; refusing empty generation")
def page(m):
 n=e(m["name"]); cat=e(m.get("category") or "Услуги частного мастера"); city=e(m.get("city")); desc=e(m.get("description") or (cat+" "+city)); mid=e(m["id"]); canonical=f"{BASE}/masters/{mid}/"
 photo=m.get("image_url") or ""; img=f'<img src="{e(photo)}" alt="{n}" loading="lazy">' if photo.startswith("https://") else ""
 return f'''<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{n} — {cat} | РЯДОМ</title><meta name="description" content="{desc}. Профиль частного мастера в каталоге РЯДОМ."><link rel="canonical" href="{canonical}"><meta name="robots" content="index,follow"><style>body{{margin:0;background:#f6f4fb;color:#211d2d;font:16px/1.6 Arial,sans-serif}}main{{max-width:720px;margin:32px auto;padding:32px;background:white;border-radius:20px}}a{{color:#6d4bd1}}h1{{line-height:1.2}}.tag{{color:#6145ad;background:#f1edfb;padding:6px 12px;border-radius:20px}}img{{max-width:100%;max-height:300px;object-fit:cover;border-radius:14px}}.cta{{display:inline-block;background:#6d4bd1;color:white;padding:12px 18px;border-radius:12px;text-decoration:none}}</style></head><body><main><a href="{BASE}/">РЯДОМ</a><p><span class="tag">{cat}</span></p><h1>{n}</h1><p>📍 {city}</p>{img}<p>{desc}</p><p>Уточните у специалиста доступность, перечень работ и стоимость. Номер телефона на этой SEO-странице не публикуется.</p><a class="cta" href="{BASE}/#services">Открыть каталог и контакты</a><p><small>Информация для ознакомления. Условия и стоимость уточняйте у мастера.</small></p></main></body></html>'''
OUT.mkdir(parents=True,exist_ok=True)
links=[]
for m in rows:
 mid=str(m["id"]); d=OUT/"masters"/mid; d.mkdir(parents=True,exist_ok=True); (d/"index.html").write_text(page(m),encoding="utf-8")
 links.append(f'<li><a href="{BASE}/masters/{e(mid)}/">{e(m["name"])}</a> — {e(m.get("category"))} {e(m.get("city"))}</li>')
d=OUT/"masters"; d.mkdir(parents=True,exist_ok=True)
(d/"index.html").write_text("<!doctype html><html lang='ru'><meta charset='utf-8'><title>Мастера — РЯДОМ</title><h1>Частные мастера</h1><ul>"+"".join(links)+"</ul></html>",encoding="utf-8")
ns="{http://www.sitemaps.org/schemas/sitemap/0.9}"; root=ET.parse("sitemap.xml").getroot()
known={x.text for x in root.findall(f"{ns}url/{ns}loc")}
for m in rows:
 u=f'{BASE}/masters/{m["id"]}/'
 if u not in known:
  node=ET.SubElement(root,f"{ns}url"); ET.SubElement(node,f"{ns}loc").text=u; ET.SubElement(node,f"{ns}changefreq").text="weekly"; ET.SubElement(node,f"{ns}priority").text="0.6"
ET.indent(root,space="  "); ET.ElementTree(root).write(OUT/"sitemap-preview.xml",encoding="utf-8",xml_declaration=True)
print(f"Generated {len(rows)} public master profile pages; no phone numbers included.")
