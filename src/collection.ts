import { createContext } from 'react'
import data from './samples.json'

export type Id = string
type Photo = {
  full?: string
  small?: string
  alt: string
  ratio?: number
  credit?: string
  url?: string
  version?: string
}
type Album = { title: string; photos: Id[] }
type Catalog = {
  photos: Record<Id, Photo>
  albums: Album[]
  categories: Record<string, Id[]>
  all: Id[]
  partial?: boolean
}
type RemoteAlbum = { title: string; category?: string; photos: (Photo & { id: string })[] }
export function photoUrl(id: Id, photo: Photo, width: 720 | 1440) {
  if (photo.full)
    return import.meta.env.BASE_URL + 'photos/' + (width === 720 ? photo.small : photo.full)
  return photo.version === undefined
    ? '/photos/' + id + '-' + width + '.webp'
    : '/api/photo/' + id + '/' + width + '?v=' + encodeURIComponent(photo.version)
}
const albums: { title: string; photos: Id[] }[] = [
  { title: 'High Country', photos: ['21', '18', '107', 'm40', '100', 'm43'] },
  { title: 'Japan on Film', photos: ['3', '7', '0', '8', '1', '4'] },
  { title: 'Black Shores', photos: ['35', 'm18', '27', 'm15', '32', 'm17'] },
  { title: 'Into the Pines', photos: ['m57', '36', '40', '42', '39', '37'] },
  { title: 'Fleeting Light', photos: ['50', '57', 'm62', '53', 'm74', 'm28'] },
  { title: 'Shifting Sands', photos: ['74', '79', '75', '83', '72', '77'] },
]

// Reading order alternates between the upper and lower strips.
const all: Id[] = [
  '21',
  '27',
  '7',
  '50',
  '35',
  '36',
  '79',
  '74',
  '40',
  '1',
  'm74',
  '100',
  '18',
  '53',
  '4',
  '32',
  'm15',
  'm40',
  '75',
  '39',
  '57',
  '83',
  '107',
  '8',
  'm18',
  'm62',
  '42',
  'm43',
  '77',
  'm17',
  '0',
  '72',
  'm28',
  '37',
  'm57',
  '3',
]
const categories: Record<string, Id[]> = {
  Landscape: ['21', '74', '100', 'm40', '32', '75', '107', '18', 'm43', '72'],
  Nature: ['37', '35', '40', '27', 'm62', '36', 'm15', '39', 'm57', '42'],
  Travel: ['0', 'm18', '4', 'm17', '7', '3', '8', '1', 'm28', '18'],
  Everyday: ['50', '1', 'm74', '7', 'm28', '8', '3', 'm62', '0', '4'],
  Experimental: ['57', '83', '53', '77', '79', 'm74', '75', 'm43'],
}

const demo: Catalog = { photos: data, albums, categories, all }
export const Collection = createContext(demo)

export async function loadCollection(): Promise<Catalog> {
  if (import.meta.env.MODE === 'demo') return demo
  const response = await fetch(
    import.meta.env.MODE === 'r2' ? '/api/gallery' : import.meta.env.BASE_URL + 'gallery.json',
  )
  if (!response.ok) throw Error('Unable to load albums')
  const catalog: { demo?: boolean; albums: RemoteAlbum[]; partial?: boolean } = await response.json()
  if (catalog.demo) return demo
  const result: Catalog = {
    photos: {},
    albums: [],
    categories: Object.create(null),
    all: [],
    partial: catalog.partial,
  }
  for (const album of catalog.albums) {
    const ids = album.photos.map((photo) => {
      result.photos[photo.id] = photo
      result.all.push(photo.id)
      return photo.id
    })
    result.albums.push({ title: album.title, photos: ids })
    const key = album.category || album.title
    ;(result.categories[key] ??= []).push(...ids)
  }
  return result
}
