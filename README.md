# dickandgee.com

Dick and Gee Sauvageau's Christmas letters (2002 on), trips, and stories.

```
npm run build             src/ + static/  ->  dist/
npm run deploy            build, then upload dist/ with WinSCP (changed files only)
npm run deploy:preview    build, then list what would be uploaded
npm run deploy -- --delete   ...and remove server files no longer in dist/
```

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
| `src/pages/` | the portal (`index.html`) and `trips/index.html` |
| `static/` | copied as-is: `images/`, `trips/`, `stories/`, `.htaccess` |
| `scripts/` | `build.mjs`, `deploy.mjs`, and the one-time `migrate.mjs` |

Write links root-relative (`/images/x.jpg`, `/trips/ireland/`). The build
makes them relative, so the same files work at `dickandgee.com/` and at
`sauyet.com/DickAndGee2/`. The build also flags any broken link, including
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
3. `npm run build`, check it at dickandgee.local, then `npm run deploy`.

The index, the portal, and the previous/next links pick up the new year
on their own.

## The server

`deploy` uploads to `/www/DickAndGee`, the web root of dickandgee.com
(`/home/sauyet/www/DickAndGee`). The old hand-built site is kept locally in
`../DickAndGee_1`.

The old server folder's `images/` was a symlink to sauyet.com's shared
`/www/images`. This site has its own real `images/` folder, so it must not deploy
through that symlink. `--delete` refuses to run until the server folder has
this site's `.htaccess`.
