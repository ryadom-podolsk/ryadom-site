#!/usr/bin/env python3
"""Collect candidate events from official Podolsk museum pages.
Candidates are appended to events.json with approved=false; the public site
continues to show approved events only. Conservative parsing: uncertain items
are skipped rather than guessed.
"""
import json
import re
import hashlib
from urllib.parse import urlparse
from datetime import date, datetime
from zoneinfo import ZoneInfo
from pathlib import Path
from urllib.request import Request, urlopen
from html.parser import HTMLParser

ROOT = Path(__file__).resolve().parents[1]
EVENTS_FILE = ROOT / "events.json"
SOURCES = [
    {
        "url": "https://pkmuseum.ru/prazdnichnye-meroprijatija-v-pkm/",
        "venue_main": "Подольский краеведческий музей, Главный дом",
        "address_main": "Подольск, Советская площадь, 7",
        "venue_klimovsk": "Климовский отдел краеведения",
        "address_klimovsk": "Подольск, микрорайон Климовск, проспект 50 лет Октября, 24А",
    }
]
MONTHS = {
    "января": 1, "февраля": 2, "марта": 3, "апреля": 4,
    "мая": 5, "июня": 6, "июля": 7, "августа": 8,
    "сентября": 9, "октября": 10, "ноября": 11, "декабря": 12,
}

class TextExtractor(HTMLParser):
    def __init__(self):
        super().__init__()
        self.parts = []
        self.skip = 0
    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style", "nav", "footer", "header"):
            self.skip += 1
        if tag in ("p", "li", "br", "h1", "h2", "h3"):
            self.parts.append("\n")
    def handle_endtag(self, tag):
        if tag in ("script", "style", "nav", "footer", "header") and self.skip:
            self.skip -= 1
        if tag in ("p", "li", "h1", "h2", "h3"):
            self.parts.append("\n")
    def handle_data(self, data):
        if not self.skip:
            self.parts.append(data)

def fetch_text(url):
    req = Request(url, headers={"User-Agent": "RyadomPodolskAfishaBot/1.0 (+https://github.com/ryadom-podolsk/ryadom-site)"})
    with urlopen(req, timeout=30) as response:
        raw = response.read().decode("utf-8", "replace")
    parser = TextExtractor()
    parser.feed(raw)
    return re.sub(r"[ \t]+", " ", "".join(parser.parts))

def parse_source(source):
    text = fetch_text(source["url"])
    # The source article groups each venue and then lists events as separate text blocks.
    blocks = [re.sub(r"\s+", " ", x).strip(" •☃❄✅❗🎄🏛") for x in text.splitlines()]
    current_venue = source["venue_main"]
    current_address = source["address_main"]
    candidates = []
    date_re = re.compile(
        r"^(?:☃\s*)?(\d{1,2})\s+(января|февраля|марта|апреля|мая|июня|июля|августа|сентября|октября|ноября|декабря)"
        r"(?:\s+(\d{4})\s*г?\.?)?\s*(?:в\s+(\d{1,2}:\d{2})\s*[–—-]\s*|[–—-]\s*)?(.*)$",
        re.IGNORECASE,
    )
    for block in blocks:
        low = block.lower()
        if "климовский отдел краеведения" in low:
            current_venue, current_address = source["venue_klimovsk"], source["address_klimovsk"]
            continue
        if "подольский краеведческий музей" in low or "главный дом" in low:
            current_venue, current_address = source["venue_main"], source["address_main"]
            continue
        match = date_re.match(block)
        if not match:
            continue
        day, month_name, year, time, title = match.groups()
        title = re.sub(r"\s+", " ", title).strip(" .;:–—-")
        if not time or len(title) < 8:
            continue
        month = MONTHS[month_name.lower()]
        moscow_today = datetime.now(ZoneInfo("Europe/Moscow")).date()
        event_year = int(year) if year else (moscow_today.year + (1 if month < moscow_today.month else 0))
        try:
            event_date = date(event_year, month, int(day))
        except ValueError:
            continue
        moscow_today = datetime.now(ZoneInfo("Europe/Moscow")).date()
        if event_date < moscow_today or event_date.year > moscow_today.year + 2:
            continue
        # Reject headings, opening-hour notes, and non-event prose.
        if not re.search(r"мастер-класс|экскурс|занятие|концерт|спектакль|представлен|мероприят", title, re.I):
            continue
        event_id = "museum-" + hashlib.sha1((source["url"] + event_date.isoformat() + time + title).encode()).hexdigest()[:12]
        if urlparse(source["url"]).hostname not in {"pkmuseum.ru", "www.pkmuseum.ru"}:
            continue
        if not (title and time and current_venue and current_address and event_date >= moscow_today):
            continue
        candidates.append({
            "id": event_id,
            "title": title,
            "date": event_date.isoformat(),
            "time": time,
            "venue": current_venue,
            "address": current_address,
            "price": "Требует проверки у организатора",
            "description": "Событие найдено на официальном сайте организатора. Проверьте детали перед публикацией.",
            "source": source["url"],
            "approved": False,
            "cancelled": False,
        })
    return candidates

def main():
    if EVENTS_FILE.exists():
        existing = json.loads(EVENTS_FILE.read_text(encoding="utf-8"))
    else:
        existing = []
    if not isinstance(existing, list):
        raise SystemExit("events.json must contain a JSON array")

    # Remove expired events automatically using Podolsk/Moscow calendar date.
    today = datetime.now(ZoneInfo("Europe/Moscow")).date()
    before_prune = len(existing)
    kept = []
    for item in existing:
        if not isinstance(item, dict):
            kept.append(item)
            continue
        raw_date = item.get("date")
        try:
            event_date = date.fromisoformat(str(raw_date))
        except (TypeError, ValueError):
            # Keep malformed/uncertain records for owner review; never delete by guess.
            kept.append(item)
            continue
        if event_date >= today:
            kept.append(item)
    removed_expired = before_prune - len(kept)
    existing = kept

    known = {str(item.get("id")) for item in existing if isinstance(item, dict)}
    def normalized_title(value):
        value = re.sub(r"\\s*\\([^)]*\\)\\s*$", "", str(value or ""))
        value = re.sub(r"^(интерактивное занятие|мастер-класс|экскурсия)\\s+", "", value, flags=re.I)
        return re.sub(r"[^0-9a-zа-яё]+", "", value.casefold())

    known_keys = {(item.get("date"), item.get("time"), normalized_title(item.get("title"))) for item in existing if isinstance(item, dict)}
    added = []
    failed_sources = []
    for source in SOURCES:
        try:
            source_events = parse_source(source)
        except Exception as error:
            # Temporary outages at official sources must not break the scheduled workflow.
            failed_sources.append((source["url"], str(error)[:300]))
            print(f"WARNING: could not read {source['url']}: {error}")
            continue
        for event in source_events:
            key = (event["date"], event["time"], normalized_title(event["title"]))
            if event["id"] not in known and key not in known_keys:
                existing.append(event)
                added.append(event)
                known.add(event["id"])
                known_keys.add(key)
    EVENTS_FILE.write_text(json.dumps(existing, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Removed {removed_expired} expired event(s) dated before {today.isoformat()} (Moscow time).")
    print(f"Found {len(added)} new candidate(s); all saved with approved=false for owner moderation.")
    if failed_sources:
        print(f"WARNING: {len(failed_sources)} source(s) could not be checked; existing events were preserved.")
    for event in added:
        print(f"- {event['date']} {event['time']} — {event['title']}")

if __name__ == "__main__":
    main()
