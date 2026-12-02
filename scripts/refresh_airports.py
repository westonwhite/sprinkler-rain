#!/usr/bin/env python3
"""Refresh KPIE / KCLW / KTPA daily rain in data/daily.json from the free Iowa Environmental Mesonet API.

Only the three airport fields are touched. Every other field (AcuRite, nearby station, pump, notes) is
left exactly as it is. Missing readings stay null; nothing is invented.
"""
import csv, datetime, io, json, os, sys, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DAILY = os.path.join(ROOT, "data", "daily.json")
FIELDS = {"PIE": "kpie_in", "CLW": "kclw_in", "TPA": "ktpa_in"}
LOOKBACK_DAYS = 10
BLANK = {"acurite_rain_in": None, "nearby_station_rain_in": None, "kpie_in": None, "kclw_in": None,
         "ktpa_in": None, "pump_ran": None, "pump_minutes": None, "skipped": None, "skip_reason": None, "notes": ""}


def fetch(station, d1, d2):
    url = ("https://mesonet.agron.iastate.edu/cgi-bin/request/daily.py?network=FL_ASOS&stations=%s"
           "&year1=%d&month1=%d&day1=%d&year2=%d&month2=%d&day2=%d&format=csv"
           % (station, d1.year, d1.month, d1.day, d2.year, d2.month, d2.day))
    with urllib.request.urlopen(url, timeout=60) as r:
        text = r.read().decode("utf-8")
    out = {}
    for row in csv.DictReader(io.StringIO(text)):
        try:
            # trace amounts (0.0001) round to 0.00
            out[row["day"]] = round(float(row["precip_in"]), 2)
        except (ValueError, KeyError, TypeError):
            out[row["day"]] = None
    return out


def main():
    with open(DAILY) as f:
        rows = json.load(f)
    by_date = {r["date"]: r for r in rows}
    today = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=-5))).date()
    start = today - datetime.timedelta(days=LOOKBACK_DAYS)
    changed = 0
    for station, field in FIELDS.items():
        try:
            got = fetch(station, start, today)
        except Exception as e:  # keep going; leave old values alone
            print("warning: %s fetch failed: %s" % (station, e), file=sys.stderr)
            continue
        for day, val in got.items():
            row = by_date.get(day)
            if row is None:
                row = dict(BLANK, date=day)
                by_date[day] = row
            if val is not None and row.get(field) != val:
                row[field] = val
                changed += 1
    merged = sorted(by_date.values(), key=lambda r: r["date"], reverse=True)
    with open(DAILY, "w") as f:
        json.dump(merged, f, indent=1)
        f.write("\n")
    print("updated %d airport values; %d days total" % (changed, len(merged)))


if __name__ == "__main__":
    main()
