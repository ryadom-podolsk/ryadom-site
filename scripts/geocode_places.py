#!/usr/bin/env python3
"""Find conservative, reviewable coordinates for active Ryadom places.

Only exact street + house-number matches in Podolsk/Klimovsk are accepted.
This script never writes to Supabase; it emits a JSON review artifact.
"""
import json, re, time
from urllib.parse import urlencode
from urllib.request import Request, urlopen

SUPABASE_URL = "https://abwqkyvlcdnbpaslghma.supabase.co"
SUPABASE_KEY = "sb_publishable_iHMlkBfEmPjGjJNIRctdxw_1u92gjfS"
HEADERS = {"apikey": SUPABASE_KEY, "Accept-Profile": "public", "User-Agent": "RyadomPodolskCoordinateReview/1.0"}
ALLOWED_LOCALITIES = {"подольск", "климовск"}
def norm(s):
    s = (s or "").lower().replace("ё", "е")
    return re.sub(r"[^a-zа-я0-9]+", "", s)
def norm_street(s):
    s = (s or "").lower().replace("ё", "е").strip()
    s = re.sub(r"^(улица|ул\\.?|проспект|пр-т|шоссе|бульвар|проезд)\\s*", "", s)
    s = re.sub(r"\\s*(улица|ул\\.?|проспект|пр-т|шоссе|бульвар|проезд)$", "", s)
    return norm(s)
def parse_address(addr):
    """Extract only an unambiguous street + house pair from comma-separated addresses."""
    raw = (addr or "").strip()
    if not raw or re.search(r"рядом с домом|территория", raw, re.I):
        return None, None
    parts = [x.strip() for x in raw.split(",") if x.strip()]
    house_re = re.compile(r"^(?:дом\s*)?(\d+[а-яa-z]?(?:/\d+[а-яa-z]?)?(?:к\d+)?)(?:\s*(?:стр\.?\s*\d+|корп\.?\s*\d+))?$", re.I)
    matches = []
    for i, part in enumerate(parts):
        m = house_re.match(part)
        if m:
            matches.append((i, m.group(1).lower()))
    if len(matches) != 1:
        return None, None
    i, house = matches[0]
    if i == 0:
        return None, None
    street = parts[i-1]
    street = re.sub(r"^(улица|ул\.?|проспект|пр-т|шоссе|бульвар|проезд)\s*", "", street, flags=re.I)
    # Reject highway kilometre markers and non-street descriptions.
    if not street or re.search(r"километр|территория|рядом|тц", street, re.I):
        return None, None
    return street.strip(), house

def get_json(url, headers=HEADERS):
    req = Request(url, headers=headers)
    with urlopen(req, timeout=30) as r: return json.loads(r.read().decode("utf-8"))
def main():
    url = SUPABASE_URL + "/rest/v1/places?" + urlencode({"select":"id,name,city,address,latitude,longitude","is_active":"eq.true","or":"(latitude.is.null,longitude.is.null)","order":"city.asc,name.asc"})
    places = get_json(url)
    accepted, skipped = [], []
    for p in places:
        street, house = parse_address(p.get("address",""))
        if not street or not house:
            skipped.append({"id":p["id"],"name":p["name"],"address":p.get("address"),"reason":"Не удалось безопасно выделить улицу и номер дома"})
            continue
        query = ", ".join(x for x in [p.get("address"), p.get("city"), "Подольск", "Московская область", "Россия"] if x)
        try:
            data = get_json("https://nominatim.openstreetmap.org/search?" + urlencode({"q":query,"format":"jsonv2","addressdetails":1,"limit":5,"accept-language":"ru"}), {"User-Agent":"RyadomPodolskCoordinateReview/1.0 (one-time address review; contact via repository)"})
        except Exception as e:
            skipped.append({"id":p["id"],"name":p["name"],"address":p.get("address"),"reason":"Ошибка геокодера: "+str(e)[:180]})
            time.sleep(1.1); continue
        match = None
        alternatives = []
        for f in data:
            props = f.get("address",{})
            coords = [float(f.get("lon",0)), float(f.get("lat",0))]
            got_house = norm(str(props.get("house_number","")))
            got_street = norm_street(props.get("road") or props.get("pedestrian") or props.get("residential") or "")
            locality_values = {norm(props.get(k,"")) for k in ("city","town","village","suburb","city_district","municipality")}
            locality = next((v for v in locality_values if v in {norm("Подольск"), norm("Климовск")}), "")
            if len(coords)!=2 or not (37.2 < coords[0] < 37.9 and 55.2 < coords[1] < 55.6):
                continue
            street_match = got_street == norm_street(street)
            house_match = got_house == norm(house)
            locality_match = locality in {norm("Подольск"), norm("Климовск")}
            if street_match or house_match or locality_match:
                alternatives.append({"latitude":coords[1],"longitude":coords[0],"street":props.get("road") or props.get("pedestrian") or props.get("residential"),"house":props.get("house_number"),"locality":next((props.get(k) for k in ("city","town","village","suburb","city_district","municipality") if norm(props.get(k,"")) in {norm("Подольск"),norm("Климовск")}),None),"display_name":f.get("display_name"),"street_match":street_match,"house_match":house_match,"locality_match":locality_match})
            if not street_match or not house_match or not locality_match:
                continue
            lon,lat = coords
            if not (37.2 < lon < 37.9 and 55.2 < lat < 55.6): continue
            match = {"latitude":lat,"longitude":lon,"matched_street":got_street,"matched_house":props.get("house_number"),"matched_locality":next((props.get(k) for k in ("city","town","village","suburb","city_district","municipality") if norm(props.get(k,"")) in {norm("Подольск"),norm("Климовск")}),None),"osm_type":f.get("osm_type"),"osm_id":f.get("osm_id")}
            break
        if match:
            accepted.append({"id":p["id"],"name":p["name"],"city":p.get("city"),"address":p.get("address"),**match})
        else:
            skipped.append({"id":p["id"],"name":p["name"],"address":p.get("address"),"reason":"Нет точного совпадения улицы, дома и населённого пункта","alternatives":alternatives[:5]})
        time.sleep(1.1)
    result = {"total_checked":len(places),"confirmed_candidates":len(accepted),"not_confirmed":len(skipped),"candidates":accepted,"skipped":skipped}
    with open("geocoding-review.json","w",encoding="utf-8") as f: json.dump(result,f,ensure_ascii=False,indent=2)
    print(json.dumps({k:result[k] for k in ("total_checked","confirmed_candidates","not_confirmed")},ensure_ascii=False))
if __name__ == "__main__": main()
