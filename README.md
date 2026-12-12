# narmeen07.github.io

Personal research site. Plain HTML, CSS and a few small scripts. No build step.

## Files

- `index.html` holds all the words: about, news, publications, writing, education and the personal section.
- `assets/simple.css` holds the look: colours, fonts and layout.
- `assets/me.jpg` is the portrait in the sidebar (square, 1440 px).
- `assets/globe.js` draws the globe in "Beyond the papers" and computes the distances between places.
- `assets/land-dots.js` is the list of dots that mark land on the globe. It was made from Natural Earth 1:110m land data, which is public domain.
- `assets/favicon.svg` is the browser-tab icon.

## Preview on your own machine

```sh
python3 -m http.server 8765 --bind 127.0.0.1
```

Then open http://127.0.0.1:8765/

## Common edits

- **Add a news item.** In `index.html`, copy one `<li>` inside `<div class="news">`, newest first.
- **Add a paper.** In `index.html`, copy one `<li>` block inside `<ul class="pubs">` and change the title, link, authors and venue.
- **Update the date in the footer** when you change the content.
- After changing a CSS or JS file, bump its `?v=` tag in `index.html` so browsers fetch the new copy.
