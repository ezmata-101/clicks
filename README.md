# Halflight

A read-only photography exhibition with looping film strips, album previews, keyboard and touch navigation, and a particle globe transition. [Open the gallery](https://ezmata-101.github.io/clicks/).

## Run locally

Use Node.js 24 or newer. Run `npm ci` and `npm run dev` to see the public gallery. Run `npm test`, `npm run build` and `npm run preview` to check the static site.

## Publishing

GitHub Pages is the default. Push to `main` to build and deploy via [GitHub Actions](.github/workflows/pages.yml). The build uses the sanitized display images in `gallery/` to produce thumbnails and a static catalog. No Cloudflare credentials are needed.

See [publishing instructions](PUBLISH.md) for how to add and remove photographs. [Cloudflare R2 and Google Drive](SOURCES.md) remain separate, optional sources for the Worker deployment.
