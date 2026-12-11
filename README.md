# AI Step Tracker

Cloud-synced step tracker hosted on GitHub Pages and backed by Google Sheets through Google Apps Script.

## Files
- `index.html` — application layout and dashboard sections.
- `style.css` — responsive mobile-first styling.
- `app.js` — data loading/saving, calculations, chart, heatmap, leaderboard and insights.
- `DeveloperGuide.md` — architecture and maintenance notes.

## Current features
- Samsung Health steps plus adjusted Zepp steps (raw Zepp × 1.2).
- Cycling distance converted to equivalent steps (km × 400).
- Google Sheets historical storage and date-based updates.
- Default goal of 9,000 steps for new dates.
- Current and previous Sunday–Saturday weekly averages.
- Last six calendar months total, including the selected month.
- Last six calendar weeks total, including the selected week.
- Six-week Sunday–Saturday calendar heatmap.
- Leaderboard excludes dates with non-zero cycling-equivalent steps.
- Monthly chart, streak, best day and insights.

## API endpoint
The frontend currently uses the Apps Script URL configured at the top of `app.js`. Keep that URL in sync with the deployed Web App URL if the deployment changes.

## Deploy frontend
Commit and push `index.html`, `style.css`, `app.js`, and documentation to the GitHub Pages branch. The HTML references `app.js?v=3` to help avoid stale browser caching; increment the query version after future JavaScript changes if needed.

## Data model
Google Sheets columns remain:
A Date | B Samsung | C Zepp (adjusted) | D Cycling Distance (km) | E Cycling Steps | F Goal | G Total

No Apps Script schema change is required for this dashboard update.


### Dashboard analytics

The dashboard includes six monthly total tiles, six Sunday–Saturday weekly total tiles, goal achievement rate for the last 30 days, 30-day daily average, selected-month cycling distance, most active weekday, and personal records (best walking day, longest goal streak, and highest completed weekly total).
