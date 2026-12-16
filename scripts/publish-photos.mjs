import {
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
  mkdtempSync,
  unlinkSync,
  rmdirSync,
} from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { execFileSync } from 'node:child_process'

const live = process.argv[2] === '--live'
const albums = JSON.parse(readFileSync('albums.r2.json', 'utf8'))
const config = readFileSync('wrangler.jsonc', 'utf8')
const bucket = config.match(/"bucket_name"\s*:\s*"([^"]+)"/)?.[1]
if (!bucket) throw Error('Missing R2 bucket name')
const uploads = []
for (const album of albums) {
  if (album.source !== 'r2' || !/^[a-z0-9-]+\/$/.test(album.prefix)) throw Error('Invalid album prefix')
  const directory = join('photos-to-be-uploaded', album.prefix)
  const files = readdirSync(directory, { withFileTypes: true }).filter(
    (f) => f.isFile() && !f.name.startsWith('.') && /\.(jpe?g|png|webp|avif)$/i.test(f.name),
  )
  if (!files.length) throw Error('Empty folder ' + directory)
  console.log(album.title, files.length)
  for (const file of files) {
    const path = join(directory, file.name)
    const key = bucket + '/' + album.prefix + file.name
    console.log(' ', key)
    uploads.push({ path, key })
  }
}
const bytes = uploads.reduce((sum, u) => sum + statSync(u.path).size, 0)
console.log(uploads.length + ' photos, ' + (bytes / 1e6).toFixed(2) + ' MB')
const run = (cmd, ...args) => execFileSync(cmd, args, { stdio: 'inherit' })
run('npm', 'test')
run('npm', 'run', 'build:r2')
const temp = mkdtempSync(join(tmpdir(), 'halflight-'))
const secrets = join(temp, 'settings.json')
writeFileSync(secrets, JSON.stringify({ ALBUMS: JSON.stringify(albums) }), { mode: 0o600 })
try {
  const deploy = ['deploy', '--secrets-file', secrets]
  run('wrangler', ...deploy, '--dry-run')
  if (live) {
    for (const item of uploads)
      run('wrangler', 'r2', 'object', 'put', item.key, '--file', item.path, '--remote')
    run('wrangler', ...deploy)
  } else console.log('Dry run complete. No files uploaded or published.')
} finally {
  unlinkSync(secrets)
  rmdirSync(temp)
}
