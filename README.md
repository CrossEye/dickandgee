# dickandgee.com

Dick and Gee Sauvageau's Christmas letters (2002 on), trips, and stories.

```
npm run build             src/ + static/  ->  dist/
npm run edit              mark people on photos: http://localhost:8290/ (saves + rebuilds)
npm run wrap              hard-wrap letter paragraphs at 80 columns (npm run wrap -- 2027)
git push                  GitHub Actions builds and publishes to GitHub Pages
```

The site is published from <https://github.com/CrossEye/dickandgee> by
`.github/workflows/pages.yml`, at <https://dickandgee.com/>.

Locally: <http://dickandgee.local/> or <http://localhost:8280/>, served by
`~/Dev/servers/Apache24` straight from `dist/`. Configs are in `apache/`.
Apache reads its own copies in `Apache24/conf/extra/`, so copy them across
after editing and restart Apache.

## Layout

| Path | What |
|---|---|
| `src/christmas/YYYY.md` | one letter: YAML front matter, then the letter in markdown |
| `src/christmas/YYYY.css` / `.js` | optional extras for that letter only |
| `src/css/letter.css` | the shared letter stylesheet, inlined into every letter |
| `src/css/site.css` | portal, Christmas index, and trips index |
| `src/pages/` | the portal (`index.html`), `trips/index.html`, and `404.html` |
| `static/` | copied as-is: `images/`, `trips/`, `stories/`, `CNAME`, `robots.txt`, `.htaccess` |
| `scripts/` | `build.mjs`, `markdown.mjs` and the one-time `migrate.mjs` and `html2md.mjs` |

Write links root-relative (`/images/x.jpg`, `/trips/ireland/`). The build
makes them relative, so the same files work at `dickandgee.com/` and at
`crosseye.github.io/dickandgee/`. The build also flags any broken link, including
case mismatches. Windows and local Apache ignore case, but the server doesn't.

## Writing a letter

The body is the letter as it reads. The build recognises the set pieces by position:

```
Christmas, 2026                 short first line with a year -> date (right-aligned)

Dear Friends and Family,        the next short paragraph -> salutation

...paragraphs...

Love,                           ends in "," just before the signature -> closing

Dick & Gee                      short last line(s) -> signature

P.S. ...                        postscript
```

Keep the source plain ASCII: straight quotes, `--` and `---` for en and em
dashes, `...` for an ellipsis. The build turns them into the real characters
(straight quotes into curly ones too; `SMART_QUOTES=0 npm run build` to compare).

Extra syntax:

| Write | For |
|---|---|
| `:::contacts` ... `:::` | the address box; line breaks are kept, `## Heading` for its headings |
| `@@@.verse` ... `@@@` | a greeting-card verse above the letter, kept exactly (`@@@.verse.center` centres it) |
| `@@@.class` ... `@@@` | a `<div class="class">` around ordinary markdown; also overrides the automatic set pieces, e.g. `@@@.signature` |
| `@@.class some text@@` | an inline `<span class="class">` |
| raw HTML | anything else one-off |

## Front matter

```yaml
---
year: 2026
title: ...                 # default: Dick and Gee Sauvageau's 2026 Holiday Greeting
layout: column             # column | feature | two-column
photoWidth: 240            # width of the photo column(s), in px
asideColor: green          # address-box border (default red)
indent: none               # no first-line paragraph indent
thumb: /images/x.jpg       # picture for the index (default: the first photo)
thumbFocus: 0.5 0.4        # centre of the index crop, as fractions of width and height
thumbZoom: 1.5             # zoom the index crop: 1 = as wide as fits; above 1 in; below 1 out,
                           # with a blurred copy of the photo filling the edges
class: something           # extra class(es) on <body>
pictures:                  # the photo column
  - src: /images/2026/Photo.jpg
    full: /images/2026/Photo_large.jpg   # optional: what clicking opens (default: src)
    caption: Sarah, Benji, Teddy & Shiloh   # markdown; bold unless it has its own **bold**
extraPictures: [...]       # the right-hand column, for two-column
picturesHtml: |            # instead of pictures: raw HTML (the older feature photos)
dim: wash                  # people photos: wash out the rest instead of darkening it
---
```

## People on photos

A picture can list the people in it, in caption order:

```yaml
pictures:
  - src: /images/2025_FamilyAtSebago.jpg
    people:
      - {name: Amy, x: 140, y: 345, rx: 40, ry: 52, angle: 0, row: 1}
```

x, y, rx, ry are the ellipse in the photo's own pixels; `row` groups names onto
caption lines. The build draws the overlay and writes the caption. Hovering,
tapping, or tabbing to a face or a name washes out the rest of the photo and
highlights the name, all in CSS (`scripts/people.mjs`). Place the ellipses with
`npm run edit` rather than by hand.

## Adding a year

1. Put the photos in `static/images/YYYY/`.
2. Copy last year's `src/christmas/YYYY.md`, then edit the front matter and letter.
3. `npm run build`, check it at dickandgee.local, then commit and `git push`.

The index, the portal, and the previous/next links pick up the new year
on their own.

## Old addresses

GitHub Pages ignores `.htaccess`, so `404.html` redirects the old short links
(`/christmas/2019`, `/Christmas/`, `/trips/2022/Holland/`) with a little script.
`.htaccess` does the same on Apache, locally and on the old host.

## History

The site was hand-built HTML on phpwebhosting (sauyet.com's account) from 2002 to
2026. It moved to GitHub Pages in December 2026, with DNS at Cloudflare and the
registration still at GoDaddy. The old hand-built site is in `../DickAndGee_1`, and
on the old server in `/www/DickAndGee_1`.
