# GitHub Pages publishing

Use **Settings → Pages → Source → GitHub Actions**. The workflow deploys only `dist/`. The site works under a repository path or a custom domain. It does not use Cloudflare or call the Worker.

## Update the gallery

1. On the computer with the complete private collection, place images in the appropriate subfolder of `photos-to-be-uploaded/`. Use numbered descriptive filenames such as `01-Boats-at-dawn.jpg`. Only direct children are selected. To add a new album, add its ID, title and matching folder prefix in `albums.r2.json`, which is shared by both publishing options.
2. Run `npm run photos:prepare`. This rebuilds the catalog from the complete local selection, so use it only with all the intended source files present. It reuses existing sanitized images by content hash. Sharp strips metadata, applies orientation and limits public display width to 1440 pixels. To change the generated titles or captions, edit `gallery/albums.json` after preparation.
3. Run `npm run dev` to review the selection. Every file in `gallery/` will be public, including in Git history. Never put a private original there.
4. Run the following commands after reviewing your changes.

```sh
git add gallery albums.r2.json
git diff --cached --stat
git commit -m "Update gallery selection"
git push origin main
```

GitHub Actions generates 720px previews only where needed and publishes the site. No secret or personal token is needed by the workflow. View progress on the repository's Actions tab.

The local source folder, Cloudflare credentials, generated thumbnails, and deployment directories are ignored by Git. The repository contains optimized public copies. Removing a photo from the next build does not erase old commits.

## Optional Cloudflare R2 publishing

The source folders are under `photos-to-be-uploaded/`. The hidden file `.original-names.json` maps the 18 original names to the organized files and records their checksums. The publisher reads only photos directly inside the three folders in [albums.r2.json](albums.r2.json). Files in `alternates/` stay local. Rename a file before publishing to change its caption. A two-digit numeric prefix controls ordering and is hidden from captions.

1. Sign in to the [Cloudflare dashboard](https://dash.cloudflare.com/) and activate R2 if needed. Check the [R2 pricing](https://developers.cloudflare.com/r2/pricing/) and [Images allowance](https://developers.cloudflare.com/images/pricing/). R2 requires a subscription and may charge for usage above its free tier.
2. Open Terminal in the project directory. Run these commands for the initial setup. On a fresh checkout, run `npm ci` first. Skip the bucket creation command if you already created the bucket.

```sh
cd ~/photo-album
npx wrangler login
npx wrangler r2 bucket create halflight-photos
npm run r2:check
```

3. Review the filenames printed by the check. Use a dedicated private bucket and keep public bucket access disabled. If you use a different bucket, set `bucket_name` in [wrangler.jsonc](wrangler.jsonc). The Worker name is `halflight`. Change that name first if it conflicts with another site in your account.
4. To upload the originals to R2 and publish the website, run the following command.

```sh
npm run r2:publish
```

Open the URL printed by Wrangler. The command sets the Worker's ALBUMS secret to these three collections, replacing any existing selection. All supported images directly inside the configured R2 prefixes become visible as resized photos. Sample photos are excluded. The Worker generates previews and viewer images on demand. Local originals remain in place.

Running the publish command again uploads all selected files and overwrites matching R2 keys. It never deletes remote objects. If you rename or remove a photo locally after publication, remove its old object from R2 separately. For future additions you can also upload directly to the correct folder in the Cloudflare dashboard and reload the site after two minutes.
