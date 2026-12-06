# dickandgee.com

Dick and Gee Sauvageau's Christmas letters (2002 on), trips, and stories.

```
npm run build             src/ + static/  ->  dist/
git push                  GitHub Actions builds and publishes to GitHub Pages
```

The site is published from <https://github.com/CrossEye/dickandgee> by
`.github/workflows/pages.yml`, at <https://crosseye.github.io/dickandgee/> until
dickandgee.com points there.

Locally: <http://dickandgee.local/> or <http://localhost:8280/>, served by
`~/Dev/servers/Apache24` straight from `dist/`. Configs are in `apache/`.
Apache reads its own copies in `Apache24/conf/extra/`, so copy them across
after editing and restart Apache.

## Layout

| Path | What |
|---|---|
| `src/christmas/YYYY.html` | one letter: front matter, then the page content |
| `src/christmas/YYYY.css` / `.js` | optional extras for that letter only |
| `src/css/letter.css` | the shared letter stylesheet, inlined into every letter |
| `src/css/site.css` | portal, Christmas index, and trips index |
| `src/pages/` | the portal (`index.html`), `trips/index.html`, and `404.html` |
| `static/` | copied as-is: `images/`, `trips/`, `stories/`, `CNAME`, `.htaccess` |
| `scripts/` | `build.mjs`, `deploy.mjs`, and the one-time `migrate.mjs` |

Write links root-relative (`/images/x.jpg`, `/trips/ireland/`). The build
makes them relative, so the same files work at `dickandgee.com/` and at
`crosseye.github.io/dickandgee/`. The build also flags any broken link, including
case mismatches. Windows and local Apache ignore case, but the server doesn't.

## Front matter

```
---
year: 2026
title: Dick and Gee Sauvageau's 2026 Holiday Greeting
layout: column          column | feature | two-column
photoWidth: 240         width of the photo column(s), in px
asideColor: green       address-box border (default red)
indent: none            no first-line paragraph indent
thumb: /images/x.jpg    picture for the index (default: the first photo)
thumbFocus: 0.5 0.4     centre of the index crop, as fractions of width and height
thumbZoom: 1.5          zoom the index crop in (1 = as wide as possible)
class: something        extra class(es) on <body>
---
```

## Adding a year

1. Put the photos in `static/images/YYYY/`.
2. Copy last year's `src/christmas/YYYY.html`, then edit the front matter and content.
3. `npm run build`, check it at dickandgee.local, then commit and `git push`.

The index, the portal, and the previous/next links pick up the new year
on their own.

## Old addresses

GitHub Pages ignores `.htaccess`, so `404.html` redirects the old short links
(`/christmas/2019`, `/Christmas/`, `/trips/2022/Holland/`) with a little script.
`.htaccess` does the same on Apache, locally and on the old host.

## The old host

Until the DNS moves, dickandgee.com is still served by phpwebhosting from
`/www/DickAndGee`, uploaded with `npm run deploy` (WinSCP, changed files only;
`deploy:preview` lists them). Retire `scripts/deploy.mjs` after the switch.
The old hand-built site is in `../DickAndGee_1`, and on the server in
`/www/DickAndGee_1`.
