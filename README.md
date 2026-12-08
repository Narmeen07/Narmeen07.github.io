# narmeen07.github.io

Personal research site. Plain HTML, CSS and a few small scripts. No build step.

## Files

- `index.html` holds all the words: bio, research themes, publications, experience, education, the personal section and contact.
- `assets/style.css` holds the look: colours, fonts and layout.
- `assets/me.jpg` is the portrait at the top of the page. Any size works; it is cropped to a 4 by 5 frame.
- `assets/site.js` adds the thin line under the top bar when the page scrolls.
- `assets/roll.js` is the Swiss-roll figure that used to sit at the top. It is no longer loaded by the page.
- `assets/globe.js` draws the globe in "Beyond the papers" and computes the distances between places.
- `assets/land-dots.js` is the list of dots that mark land on the globe. It was made from Natural Earth 1:110m land data, which is public domain.
- `assets/favicon.svg` is the browser-tab icon.

## Preview on your own machine

```sh
python3 -m http.server 8765 --bind 127.0.0.1
```

Then open http://127.0.0.1:8765/

## Common edits

- **Add a paper.** In `index.html`, copy one `<li class="pub">` block inside the right year and change the title, link, authors and venue tag. Use `class="tag hot"` for an oral or other highlight.
- **Change the places on the globe.** In `assets/globe.js`, edit the `CITIES` list (name, latitude, longitude), then update the matching rows in `index.html`. The distances are worked out from the coordinates when the page loads.
- **Update the date in the footer** when you change the content.
