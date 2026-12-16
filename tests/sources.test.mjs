import test from 'node:test'
import assert from 'node:assert/strict'
import worker from '../worker/index.ts'

const request = (path, env, method = 'GET') =>
  worker.fetch(new Request('https://example.test/api/' + path, { method }), env)
const drive = {
  id: 'coast',
  title: 'Sea',
  source: 'google-drive',
  url: 'https://drive.google.com/drive/u/1/folders/test_folder?resourcekey=folderkey',
}
const r2 = { id: 'hills', title: 'Hills', source: 'r2', prefix: 'public/' }
function environment(...sources) {
  return {
    ALBUMS: JSON.stringify(sources),
    DRIVE_API_KEY: 'secret',
    IMAGES: {
      input(body) {
        return {
          transform(opts) {
            assert.equal(opts.fit, 'scale-down')
            return {
              async output(format) {
                assert.equal(format.format, 'image/webp')
                return { image: () => new Response('scaled to ' + opts.width).body }
              },
            }
          },
        }
      },
    },
  }
}
test('Drive lists multiple pages and serves only selected images, even after a link changes', async (t) => {
  const env = environment(drive)
  const urls = []
  t.mock.method(globalThis, 'fetch', async (path, init) => {
    const url = new URL(path)
    urls.push(url)
    assert.equal(url.origin, 'https://www.googleapis.com')
    assert.equal(init.headers.get('x-goog-api-key'), 'secret')
    if (url.searchParams.has('alt')) {
      assert.equal(url.pathname, '/drive/v3/files/img1')
      assert.equal(init.headers.get('x-goog-drive-resource-keys'), 'img1/filekey')
      return new Response('image')
    }
    if (url.searchParams.get('q').includes('newfolder')) return Response.json({ files: [] })
    assert.equal(init.headers.get('x-goog-drive-resource-keys'), 'test_folder/folderkey')
    assert.match(url.searchParams.get('q'), /'test_folder' in parents/)
    const next = url.searchParams.get('pageToken')
    return Response.json({
      nextPageToken: next ? undefined : 'next',
      files: [
        {
          id: next ? 'img2' : 'img1',
          name: 'coastal-light.jpg',
          mimeType: 'image/jpeg',
          resourceKey: 'filekey',
          modifiedTime: '2026-01-01',
          imageMediaMetadata: { width: 600, height: 400, rotation: 1 },
        },
        { id: 'hidden', mimeType: 'image/svg+xml' },
      ],
    })
  })
  const res = await request('gallery', env)
  const text = await res.text()
  assert.doesNotMatch(text, /secret|filekey|test_folder|img1/)
  const photos = JSON.parse(text).albums[0].photos
  assert.equal(photos.length, 2)
  assert.equal(photos[0].ratio, 2 / 3)
  const route = 'photo/' + photos[0].id
  assert.equal(await (await request(route + '/720', env)).text(), 'scaled to 720')
  assert.equal((await request(route + '/8000', env)).status, 404)
  assert.equal(urls.length, 3)
  env.ALBUMS = JSON.stringify([{ ...drive, url: 'https://drive.google.com/drive/folders/newfolder' }])
  assert.equal((await request(route + '/720', env)).status, 404)
})
test('R2 restricts access to direct images under the prefix and tolerates another unavailable source', async () => {
  const env = environment(r2, { ...drive, url: 'https://example.com/folders/notgoogle' })
  env.PHOTOS = {
    async list({ prefix, cursor }) {
      assert.equal(prefix, 'public/')
      const keys = cursor
        ? ['public/2.webp']
        : ['public/1.jpg', 'private/a.jpg', 'public/private/3.png', 'public/a.html']
      return { truncated: !cursor, cursor: 'page2', objects: keys.map((key) => ({ key, etag: 'v1' })) }
    },
    async get(key) {
      assert.equal(key, 'public/2.webp')
      return new Response('data')
    },
  }
  const catalog = await (await request('gallery', env)).json()
  assert.equal(catalog.partial, true)
  const photos = catalog.albums[0].photos
  assert.equal(photos.length, 2)
  const response = await request('photo/' + photos[1].id + '/1440', env)
  assert.equal(response.headers.get('cache-control'), 'no-store')
  assert.equal(await response.text(), 'scaled to 1440')
  assert.equal((await request('photo/' + 'a'.repeat(32) + '/720', env)).status, 404)
})
test('only unconfigured deployments use samples, no write API', async () => {
  assert.deepEqual(await (await request('gallery', {})).json(), { demo: true })
  assert.equal((await request('gallery', { ...environment(drive), DRIVE_API_KEY: undefined })).status, 502)
  assert.equal((await request('gallery', {}, 'POST')).status, 405)
})
