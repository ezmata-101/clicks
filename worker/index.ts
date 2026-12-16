type Env = {
  ASSETS: Fetcher
  PHOTOS?: R2Bucket
  IMAGES: ImagesBinding
  ALBUMS?: string
  DRIVE_API_KEY?: string
}
type Source = { id: string; title: string; category?: string } & (
  { source: 'google-drive'; url: string } | { source: 'r2'; prefix: string }
)
type FileEntry = {
  key: string
  name: string
  version: string
  ratio?: number
  resourceKey?: string
}
type DrivePage = {
  nextPageToken?: string
  files: {
    id: string
    name: string
    modifiedTime: string
    resourceKey?: string
    mimeType: string
    imageMediaMetadata?: { width: number; height: number; rotation?: number }
  }[]
}

const driveAPI = 'https://www.googleapis.com/drive/v3/files'
const token = /^[A-Za-z0-9_-]+$/
const imageName = /\.(?:jpe?g|png|webp|avif)$/i
const noStore = { 'Cache-Control': 'no-store' }
const error = (status: number) => new Response('Unavailable', { status, headers: noStore })

function driveHeaders(env: Env, id: string, resourceKey?: string | null) {
  if (!env.DRIVE_API_KEY) throw Error('Missing DRIVE_API_KEY')
  const headers = new Headers({ 'X-Goog-Api-Key': env.DRIVE_API_KEY })
  if (resourceKey && token.test(resourceKey))
    headers.set('X-Goog-Drive-Resource-Keys', id + '/' + resourceKey)
  return headers
}

async function listDrive(link: string, env: Env) {
  const url = new URL(link)
  const folder =
    url.pathname.match(/\/folders\/([\w-]+)\/?$/)?.[1] ??
    (url.pathname === '/open' ? url.searchParams.get('id') : null)
  if (url.origin !== 'https://drive.google.com' || !folder || !token.test(folder))
    throw Error('Invalid folder URL')
  const headers = driveHeaders(env, folder, url.searchParams.get('resourcekey'))
  const query = new URLSearchParams({
    q: "'" + folder + "' in parents and trashed = false and mimeType contains 'image/'",
    fields:
      'nextPageToken,files(id,name,mimeType,resourceKey,modifiedTime,imageMediaMetadata(width,height,rotation))',
    pageSize: '1000',
    orderBy: 'name_natural',
  })
  const entries: FileEntry[] = []
  for (;;) {
    const res = await fetch(driveAPI + '?' + query, { headers })
    if (!res.ok) throw Error('Drive listing failed (' + res.status + ')')
    const page = await res.json<DrivePage>()
    for (const file of page.files) {
      if (!token.test(file.id) || !/^image\/(jpeg|png|webp|avif)$/.test(file.mimeType)) continue
      const m = file.imageMediaMetadata
      const ratio =
        m?.width && m.height
          ? m.rotation && m.rotation % 2
            ? m.height / m.width
            : m.width / m.height
          : undefined
      entries.push({
        key: file.id,
        name: file.name,
        version: file.modifiedTime,
        resourceKey: file.resourceKey,
        ratio,
      })
    }
    if (!page.nextPageToken) return entries
    query.set('pageToken', page.nextPageToken)
  }
}

async function listR2(prefix: string, env: Env) {
  if (!env.PHOTOS) throw Error('Missing PHOTOS binding')
  if (!prefix || !prefix.endsWith('/') || prefix.startsWith('/') || prefix.includes('..'))
    throw Error('Invalid R2 prefix')
  const entries: FileEntry[] = []
  let cursor: string | undefined
  do {
    const page = await env.PHOTOS.list({ prefix, delimiter: '/', cursor, include: ['customMetadata'] })
    for (const object of page.objects) {
      const name = object.key.slice(prefix.length)
      if (
        !object.key.startsWith(prefix) ||
        name.includes('/') ||
        name.startsWith('.') ||
        !imageName.test(name)
      )
        continue
      const m = object.customMetadata
      const ratio = Number(m?.width) / Number(m?.height)
      entries.push({
        key: object.key,
        name,
        version: object.etag,
        ratio: Number.isFinite(ratio) && ratio > 0 ? ratio : undefined,
      })
    }
    cursor = page.truncated ? page.cursor : undefined
  } while (cursor)
  return entries
}

async function digest(value: string) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return Array.from(new Uint8Array(hash).slice(0, 16), (b) => b.toString(16).padStart(2, '0')).join('')
}

async function catalog(env: Env) {
  const sources: Source[] = JSON.parse(env.ALBUMS!)
  if (
    !Array.isArray(sources) ||
    !sources.length ||
    new Set(sources.map((s) => s.id)).size !== sources.length
  )
    throw Error('Expected albums with unique IDs')
  const media = new Map<string, { source: Source['source']; file: FileEntry }>()
  const results = await Promise.allSettled(
    sources.map(async (s) => {
      if (!s.id || !token.test(s.id) || !s.title?.trim() || !['google-drive', 'r2'].includes(s.source))
        throw Error('Invalid album configuration')
      const files =
        s.source === 'google-drive' ? await listDrive(s.url, env) : await listR2(s.prefix, env)
      const photos = await Promise.all(
        files.map(async (file) => {
          const id = await digest(JSON.stringify([s.id, s.source, file.key]))
          media.set(id, { source: s.source, file })
          return {
            id,
            alt:
              file.name
                .replace(imageName, '')
                .replace(/^\d{2}-/, '')
                .replace(/[_-]+/g, ' ') || s.title,
            ratio: file.ratio,
            version: file.version,
          }
        }),
      )
      return { id: s.id, title: s.title, category: s.category, photos }
    }),
  )
  const albums = results.flatMap((r, i) => {
    if (r.status === 'fulfilled') return [r.value]
    console.error('Album unavailable:', sources[i].id, r.reason.message)
    return []
  })
  if (!albums.length) throw Error('No accessible albums')
  return {
    media,
    albums: albums.filter((a) => a.photos.length),
    partial: albums.length !== sources.length,
  }
}

// Keep just the allowlist and album metadata in the isolate for two minutes.
// Never accept a caller-supplied URL, Drive ID or bucket key.
let cached: { config: string; expires: number; data: Awaited<ReturnType<typeof catalog>> } | undefined
async function getCatalog(env: Env) {
  if (cached && cached.config === env.ALBUMS && Date.now() < cached.expires) return cached.data
  const data = await catalog(env)
  cached = { config: env.ALBUMS!, expires: Date.now() + 120000, data }
  return data
}

async function photo(env: Env, id: string, size: string) {
  const entry = (await getCatalog(env)).media.get(id)
  if (!entry) return error(404)
  const { source, file } = entry
  let body
  if (source === 'r2') {
    body = (await env.PHOTOS!.get(file.key))?.body
  } else {
    const res = await fetch(driveAPI + '/' + file.key + '?alt=media', {
      headers: driveHeaders(env, file.key, file.resourceKey),
    })
    if (!res.ok) return error(502)
    body = res.body
  }
  if (!body) return error(404)
  const result = await env.IMAGES.input(body)
    .transform({ width: Number(size), fit: 'scale-down' })
    .output({ format: 'image/webp', quality: size === '720' ? 82 : 89, anim: false })
  return new Response(result.image(), {
    headers: { ...noStore, 'Content-Type': 'image/webp', 'X-Content-Type-Options': 'nosniff' },
  })
}

export default {
  async fetch(request: Request, env: Env) {
    const { pathname } = new URL(request.url)
    if (!pathname.startsWith('/api/')) return env.ASSETS.fetch(request)
    if (request.method !== 'GET') return error(405)
    try {
      if (pathname === '/api/gallery') {
        if (!env.ALBUMS) return Response.json({ demo: true }, { headers: noStore })
        const { albums, partial } = await getCatalog(env)
        return Response.json({ albums, partial }, { headers: noStore })
      }
      const match = pathname.match(/^\/api\/photo\/([a-f0-9]{32})\/(720|1440)$/)
      if (match && env.ALBUMS) return await photo(env, match[1], match[2])
      return error(404)
    } catch {
      return error(502)
    }
  },
}
