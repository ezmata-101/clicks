import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readdir, readFile } from 'node:fs/promises'
import sharp from 'sharp'

test('gallery contains only approved display WebPs and the manifest', async () => {
  const { albums } = JSON.parse(await readFile('gallery/albums.json', 'utf8'))
  const ids = albums.flatMap((a) => a.photos.map((p) => p.id))
  assert.ok(ids.length)
  assert.deepEqual(
    (await readdir('gallery')).filter((name) => name !== '.DS_Store').sort(),
    ['albums.json', ...ids.map((id) => id + '.webp')].sort(),
  )
  for (const id of ids) {
    assert.match(id, /^[a-f0-9]{24}$/)
    const meta = await sharp('gallery/' + id + '.webp').metadata()
    assert.equal(meta.format, 'webp')
    assert.ok(meta.width <= 1440)
    assert.ok(!meta.exif && !meta.xmp && !meta.iptc && !meta.orientation)
  }
})
