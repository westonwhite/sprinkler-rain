# Sprinkler & Rain Dashboard

A static dashboard for a home irrigation pump and rain gauge in north Pinellas County, FL.

Live site: https://westonwhite.github.io/sprinkler-rain/

- **Skip rule:** only the house AcuRite gauge decides skips (more than 0.10 in in a day skips until the next day). The nearby personal weather station (<1 mi) and the KPIE / KCLW / KTPA airports are comparison only.
- **Data:** `data/current.json` and `data/daily.json` (newest first). A missing reading is `null` and shows as a dash; nothing is estimated.
- **Airport refresh:** `.github/workflows/refresh-data.yml` runs daily (and on demand) and updates only the airport fields from the Iowa Environmental Mesonet.
- **Code:** plain HTML/CSS/JS, no build step. Written by Google Gemini (gemini-3.8-flash) and reviewed by gemini-4-neon.
