# Daily Coach

A private daily plan: push-ups, planks, calisthenics, calves, kegels, lymph strokes, breathing, fasting, water and desk breaks. It runs in the browser on a computer and on a phone, also offline. There is no server and no tracking. Training data stays on the device unless you turn on sync with your own secret GitHub gist.

Not medical advice.

## On the iPhone
Open the page in Safari. Tap the page button beside the address, then Share, then Add to Home Screen (under View More if you do not see it). Use the app from its icon: links in calendar reminders open Safari, which keeps separate data. Reminders come through the calendar: Settings, Calendar reminders.

## Change it
Plain HTML, CSS and JavaScript, no build step.

    python3 -m http.server 8791
    node --test tests/*.mjs

- `js/core.js` all the rules: push-ups, plank, breath, fasting, day plan, calendar
- `js/library.js` exercise texts
- `js/demo.js` the exercise picture; add `clip('move')` in `VIDEOS` and `assets/video/move-man.mp4` and `-woman.mp4`; it replaces the drawn figure
- `js/moves.js`, `js/figure.js` the drawn stand-in figures; `tests/sheet.html` shows all poses
- `js/screens/` the screens

After any change raise `VERSION` in `sw.js`, or devices keep the old copy. Pushing to `main` publishes the page.

## Credits
Figures: Quaternius, Universal Base Characters, CC0. 3D engine: three.js, MIT.
