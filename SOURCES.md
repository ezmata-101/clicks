# Connect Google Drive and Cloudflare R2

Each entry in [albums.example.json](albums.example.json) represents one album. Use either source or both. The example is a template. Keep your real configuration in a Cloudflare Worker secret named `ALBUMS`. Anyone visiting the site can see the photos, their filename-based captions and the titles of configured albums. Only include material you intend to publish.

## Set up the sources

**Google Drive**

1. Create or choose a dedicated public photography folder. Set general access to **Anyone with the link** and **Viewer**. Allow downloads. Anyone with this Drive link may also access the originals independently of the website.
2. Copy the entire folder URL, including any resource key, into the entry's `url` field. Standard Drive links containing `/folders/…` and `/open?id=…` are supported. The folder and files must be accessible anonymously. Google Photos links and restricted Drive folders are unsupported.
3. Enable the Google Drive API in a Google Cloud project. [Create an API key](https://developers.google.com/workspace/guides/create-credentials) restricted to the Google Drive API. Save it as the Worker secret `DRIVE_API_KEY`. Keep secrets out of Git, Vite variables and chat.

**Cloudflare R2**

1. Choose a private R2 bucket. In [wrangler.jsonc](wrangler.jsonc), replace `halflight-photos` with its name. Keep the binding name `PHOTOS`. For Drive alone, remove the `r2_buckets` setting.
2. Use one folder per album, for example `public/hills/`. Enter the exact case-sensitive prefix, including the final slash. No public bucket URL or R2 access keys are needed. The Worker reads objects directly using its [R2 binding](https://developers.cloudflare.com/r2/api/workers/workers-api-reference/).
3. Keep each image at its chosen source. There is no transfer from Drive to R2. Uploading the same photo to both creates two copies.

## Publish and update online

Use Node.js 24+ and run `npm ci`, `npm test`, then `npm run build:r2`. Run `npx wrangler login` and, when ready to publish, `npx wrangler deploy`. Supply the album settings when deploying. The R2 build excludes demo images. The same build and deployment can run in Cloudflare Workers Builds from a connected repository. A static-only deployment cannot run the API.

In Cloudflare **Workers & Pages → halflight → Settings → Variables and Secrets**, add the Drive key if needed and paste your edited JSON array as the **text value of a secret** named `ALBUMS`. Do not wrap the array in extra quotes or use a JSON-type variable. Deploy the settings. The Worker uses the Images binding called `IMAGES` in wrangler.jsonc.

To replace a Drive folder, edit only its URL in the array and save the updated secret. To change an R2 album, edit its prefix. Keep IDs unique and stable using letters, numbers, underscores or hyphens. Album order follows the array. Category is optional and defaults to the album title. No React edits or image imports are needed.

The Worker lists immediate children only. Use separate entries for nested folders. Supported formats are JPEG, PNG, WebP and AVIF. Drive uses natural name order and R2 uses key order. Zero-pad numeric names for consistent ordering. The Worker keeps listings in memory for up to two minutes. Reload to see changes to folder contents after that period. An open page does not poll. Empty albums are omitted. Check Worker logs for failed sources if only some albums appear.

## Storage and limits

The Worker reads the source file for each image request and uses [Cloudflare Images](https://developers.cloudflare.com/images/optimization/binding/) to return WebP at up to 720px or 1440px wide. It never writes images to storage. Responses use `Cache-Control: no-store`. Processing and browser display still involve temporary copies. There is no public original-file endpoint. Without dimensions in Drive metadata or R2 custom metadata (`width` and `height`), the gallery adjusts proportions when previews load.

Check [Images pricing](https://developers.cloudflare.com/images/pricing/), [Workers limits](https://developers.cloudflare.com/workers/platform/limits/), [R2 pricing](https://developers.cloudflare.com/r2/pricing/) and [Drive quotas](https://developers.google.com/workspace/drive/api/guides/limits) before launch. Each requested size can count separately. On-demand processing can increase latency and API usage. No paid plan or billing controls are provisioned by this project.

## Local integration testing

For a local Drive test, put the following in an untracked `.dev.vars` file with your own values. The local Worker contacts Google when configured with a real folder.

```dotenv
ALBUMS='[{"id":"coast","title":"Coast","source":"google-drive","url":"https://drive.google.com/drive/folders/REPLACE_WITH_FOLDER_ID"}]'
DRIVE_API_KEY=replace_me
```

For an isolated R2 test, use this alternative `.dev.vars` and the default bucket name.

```dotenv
ALBUMS='[{"id":"test","title":"Test","source":"r2","prefix":"test/"}]'
```

```sh
npx wrangler r2 object put halflight-photos/test/example.webp --file public/photos/21-1440.webp --local
npm run cloud:dev
```

Open the URL printed by Wrangler. The local R2 simulator is separate from your real bucket. The regular `npm run dev` command displays the local static gallery.
