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
def parse_address(addr):
    m = re.search(r"(.+? улица|улица .+?|.+? проспект|проспект .+?|.+? шоссе|шоссе .+?|.+? бульвар|бульвар .+?|.+? проезд|проезд .+?),?\s*(?:дом\s*)?([0-9]+[а-яa-z]?(?:/[0-9]+[а-яa-z]?)?(?:к[0-9]+)?)(?:\b|,|$)", addr or "", re.I)
    if not m: return None, None
    street = re.sub(r"^(улица|ул\.?|проспект|пр-т|шоссе|бульвар|проезд)\s*", "", m.group(1), flags=re.I)
    return street.strip(), m.group(2).lower()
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
        for f in data:
            props = f.get("address",{})
            coords = [float(f.get("lon",0)), float(f.get("lat",0))]
            got_house = norm(str(props.get("house_number","")))
            got_street = norm(props.get("road") or props.get("pedestrian") or props.get("residential") or "")
            locality_values = {norm(props.get(k,"")) for k in ("city","town","village","suburb","city_district","municipality")}
            locality = next((v for v in locality_values if v in {norm("Подольск"), norm("Климовск")}), "")
            if len(coords)!=2 or got_house != norm(house) or got_street != norm(street):
                continue
            if locality not in {norm("Подольск"), norm("Климовск")}:
                continue
            lon,lat = coords
            if not (37.2 < lon < 37.9 and 55.2 < lat < 55.6): continue
            match = {"latitude":lat,"longitude":lon,"matched_street":props.get("street"),"matched_house":props.get("housenumber"),"matched_locality":next((props.get(k) for k in ("city","town","village","suburb","city_district","municipality") if norm(props.get(k,"")) in {norm("Подольск"),norm("Климовск")}),None),"osm_type":f.get("osm_type"),"osm_id":f.get("osm_id")}
            break
        if match:
            accepted.append({"id":p["id"],"name":p["name"],"city":p.get("city"),"address":p.get("address"),**match})
        else:
            skipped.append({"id":p["id"],"name":p["name"],"address":p.get("address"),"reason":"Нет точного совпадения улицы, дома и населённого пункта"})
        time.sleep(1.1)
    result = {"total_checked":len(places),"confirmed_candidates":len(accepted),"not_confirmed":len(skipped),"candidates":accepted,"skipped":skipped}
    with open("geocoding-review.json","w",encoding="utf-8") as f: json.dump(result,f,ensure_ascii=False,indent=2)
    print(json.dumps({k:result[k] for k in ("total_checked","confirmed_candidates","not_confirmed")},ensure_ascii=False))
if __name__ == "__main__": main()
