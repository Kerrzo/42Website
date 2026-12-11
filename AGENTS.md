# AGENTS:42Website
global=../AGENTS.md
global_memory=../memory
## stack
astro=4; node=npm (not pnpm); site=static
## cmds
dev=`npm run dev` or `start.bat`; stop=`stop.bat` (kills :4321)
## blog
post=`data/blog/<slug>.mdx` (frontmatter title/publishedAt/summary/image/category); img=`public/blog/images/<slug>-*.webp` (photos as WebP q88, max 2000px wide); hero=frontmatter `image:` stays .jpg (og:image) + same-name .webp copy for display (`displayImage()` in src/data/images.ts); video=`public/blog/videos/`; optimise via ffmpeg straight from source (no raw copies in repo); mobile video gotcha: encode H.264 Main 3.1, yuv420p tv range (`scale=in_range=pc:out_range=tv`), `-an -movflags +faststart`, add poster jpg
## privacy (no 3rd-party request before cookie consent)
GA loads only after Accept (`window.cookieConsent` in BaseLayout head + `CookieBanner.astro`; localStorage `cookie-consent` + `cookie-consent-date`, expires 12 months; GPC = Decline; GA ad features off, no Google Ads); fonts self-hosted via `@fontsource/*` imports (no Google Fonts links); YouTube embed=`<YouTubeFacade id title />` + local thumb `public/images/youtube/<id>-video.webp` (16:9); new podcast in config.json needs `public/images/youtube/<id>.webp` (hqdefault, WebP via sharp: ffmpeg here has no libwebp); vendor libs local in `public/latham-ar/vendor/` (no CDN); new tracker/embed → update `/privacy` cookies table
## deploy
push main → GH Actions → GitHub Pages (42interactive.com); write access = gh account `dhasut42` only (`dhasut` → 403); git cred mgr caches `dhasut` → push via `git -c credential.helper= -c "credential.helper=!gh auth git-credential" push origin main`
## ports
dev=4321
## dont
- commit start.bat / stop.bat (gitignored local)
