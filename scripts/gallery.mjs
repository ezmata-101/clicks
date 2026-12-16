import { createHash } from 'node:crypto'
import { mkdir, readdir, readFile, writeFile, unlink, copyFile, lstat } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'

const source = 'photos-to-be-uploaded'
const ready = 'gallery'
const stage = '.pages'
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex').slice(0, 24)
const json = async (path) => JSON.parse(await readFile(path, 'utf8'))
const exists = async (path) => {
  try {
    return (await lstat(path)).isFile()
  } catch (error) {
    if (error.code === 'ENOENT') return false
    throw error
  }
}

async function prepare() {
  const albums = []
  const keep = new Set()
  await mkdir(ready, { recursive: true })
  for (const { id, title, prefix } of await json('albums.r2.json')) {
    if (!/^[a-z0-9-]+\/$/.test(prefix)) throw Error('Invalid folder')
    const directory = join(source, prefix)
    const files = (await readdir(directory, { withFileTypes: true }))
      .filter((f) => f.isFile() && !f.name.startsWith('.') && /\.(jpe?g|webp|png|avif)$/i.test(f.name))
      .map((f) => f.name)
      .sort()
    if (!files.length) throw Error('Empty album: ' + title)
    const photos = []
    for (const file of files) {
      const input = await readFile(join(directory, file))
      const key = hash(input)
      if (keep.has(key)) throw Error('Duplicate photo: ' + file)
      keep.add(key)
      const path = join(ready, key + '.webp')
      if (!(await exists(path))) {
        // Auto-orient before stripping metadata. Never put an input file into Git.
        const output = await sharp(input)
          .rotate()
          .resize({ width: 1440, withoutEnlargement: true })
          .toColourspace('srgb')
          .webp({ quality: 89 })
          .toBuffer()
        await writeFile(path, output, { flag: 'wx' })
      }
      const alt = file
        .replace(/\.\w+$/, '')
        .replace(/^\d+-/, '')
        .replace(/[-_]+/g, ' ')
      photos.push({ id: key, alt })
    }
    albums.push({ id, title, photos })
  }
  await writeFile(join(ready, 'albums.json'), JSON.stringify({ albums }, null, 2) + '\n')
  // Prune only generated display images for removed entries.
  for (const name of await readdir(ready)) {
    if (/^[0-9a-f]{24}\.webp$/.test(name) && !keep.has(name.slice(0, 24)))
      await unlink(join(ready, name))
  }
}

if (process.argv.includes('--prepare')) await prepare()
const { albums } = await json(join(ready, 'albums.json'))
const publicAlbums = []
const allowed = new Set()
await mkdir(join(stage, 'photos'), { recursive: true })
for (const album of albums) {
  const photos = []
  for (const { id, alt } of album.photos) {
    if (!/^[a-f0-9]{24}$/.test(id) || !alt.trim()) throw Error('Invalid photo entry')
    const file = join(ready, id + '.webp')
    if (!(await exists(file))) throw Error('Missing display image ' + file)
    const bytes = await readFile(file)
    const meta = await sharp(bytes).metadata()
    if (
      meta.format !== 'webp' ||
      meta.width > 1440 ||
      meta.exif ||
      meta.iptc ||
      meta.xmp ||
      meta.orientation
    )
      throw Error('Expected a sanitized display image: ' + file)
    const asset = hash(bytes)
    const full = asset + '.webp'
    const small = meta.width <= 720 ? full : asset + '-720.webp'
    const dest = (name) => join(stage, 'photos', name)
    if (!(await exists(dest(full)))) await copyFile(file, dest(full))
    if (!(await exists(dest(small))))
      await sharp(bytes).resize(720).webp({ quality: 82 }).toFile(dest(small))
    allowed.add(full)
    allowed.add(small)
    photos.push({ id, alt, ratio: meta.width / meta.height, full, small })
  }
  publicAlbums.push({ title: album.title, category: album.category, photos })
}
for (const name of await readdir(join(stage, 'photos'))) {
  if (!allowed.has(name) && /^[a-f0-9]{24}(-720)?\.webp$/.test(name))
    await unlink(join(stage, 'photos', name))
}
await writeFile(join(stage, 'gallery.json'), JSON.stringify({ albums: publicAlbums }))
console.log(publicAlbums.map((a) => a.title + ' (' + a.photos.length + ')').join(', '))
