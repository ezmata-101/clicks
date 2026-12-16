import { useContext, useState, useLayoutEffect, useRef } from 'react'
import { ArrowLeft, ArrowRight, Pause, Play } from 'lucide-react'
import { motion } from 'motion/react'
import { Collection, photoUrl, type Id } from './collection'
import { useFilm } from './useFilm'

export type Selection = { photos: Id[]; index: number; album?: string }

function Picture({
  id,
  decorative = false,
  onRatio,
}: {
  id: Id
  decorative?: boolean
  onRatio?: (ratio: number) => void
}) {
  const photo = useContext(Collection).photos[id]
  return (
    <img
      alt={decorative ? '' : photo.alt}
      draggable={false}
      src={photoUrl(id, photo, 720)}
      onLoad={(e) => {
        const img = e.currentTarget
        onRatio?.(img.naturalWidth / img.naturalHeight)
      }}
      onError={(e) => {
        e.currentTarget.alt = 'Photograph unavailable'
      }}
      decoding="async"
      loading="lazy"
    />
  )
}

type Props = {
  photos: Id[]
  albumView: boolean
  reduced: boolean
  blocked: boolean
  distance: { current: number }
  show: (s: Selection) => void
}

function Track({ children }: { children: React.ReactNode }) {
  const run = useRef<HTMLDivElement>(null)
  const [copies, setCopies] = useState(2)
  useLayoutEffect(() => {
    const observer = new ResizeObserver(() => {
      const width = parseFloat(getComputedStyle(run.current!).width)
      if (width) setCopies(1 + Math.ceil(window.innerWidth / width))
    })
    observer.observe(run.current!)
    observer.observe(document.documentElement)
    return () => observer.disconnect()
  }, [])
  return (
    <div className="track">
      {Array.from({ length: copies }, (_, i) => (
        <div className="run" ref={i === 0 ? run : null} key={i}>
          {children}
        </div>
      ))}
    </div>
  )
}

export function Gallery({ photos, reduced, albumView, blocked, distance, show }: Props) {
  const { albums, photos: entries } = useContext(Collection)
  const [ratios, setRatios] = useState<Record<string, number>>({})
  const single = (albumView ? albums : photos).length === 1
  const query = '(max-aspect-ratio: 2/3) and (min-height: 630px)'
  const [portrait, setPortrait] = useState(() => matchMedia(query).matches)
  useLayoutEffect(() => {
    const media = matchMedia(query)
    const sync = () => setPortrait(media.matches)
    media.addEventListener('change', sync)
    return () => media.removeEventListener('change', sync)
  }, [])
  const triple = portrait && !albumView && photos.length >= 18
  const [playing, setPlaying] = useState(false)
  const stop = () => setPlaying(false)
  const { stage, ruler, step } = useFilm({
    playing,
    reduced,
    stop,
    blocked,
    albumView,
    distance,
    triple,
  })
  function open(selection: Selection) {
    stop()
    show(selection)
  }
  const oneRow = !albumView && photos.length <= 6
  const rows = oneRow ? [photos] : [photos.filter((_, i) => !(i % 2)), photos.filter((_, i) => i % 2)]
  if (triple) {
    // Lead the third strip with the forest and dunes, then balance the remaining frames.
    const bottom = rows[1].splice(2, 2)
    bottom.push(...rows[0].splice(12), ...rows[1].splice(12))
    rows.push(bottom)
  }
  return (
    <>
      <motion.main
        ref={stage}
        className={
          'stage ' +
          (albumView ? 'albums' : triple ? 'photos triple' : 'photos') +
          (single ? ' single' : '') +
          (oneRow ? ' one-row' : '')
        }
        aria-label={albumView ? 'Albums' : 'Photographs'}
        onFocus={(e) => {
          if (e.target.matches(':focus-visible')) stop()
        }}
        initial={{ opacity: 0, scale: reduced ? 1 : 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: reduced ? 1 : 1.025 }}
        transition={{ duration: reduced ? 0 : 0.32, ease: [0.22, 0.65, 0.24, 1] }}
      >
        {albumView ? (
          <Track>
            {albums.map(({ title, photos }, i) => (
              <button
                key={photos[0]}
                className="album"
                onClick={() => open({ album: title, photos, index: 0 })}
              >
                <span className="stack">
                  {photos.slice(0, 3).map((id) => (
                    <Picture key={id} id={id} decorative />
                  ))}
                </span>
                <span className="album-label">
                  <span className="number">{String(i + 1).padStart(2, '0')}</span>
                  {title}
                  <sup>{photos.length}</sup>
                </span>
              </button>
            ))}
          </Track>
        ) : (
          rows.map((row, i) => (
            <Track key={String(triple) + i}>
              {row.map((id) => (
                <button
                  key={id}
                  className="print"
                  style={{ aspectRatio: ratios[id] || entries[id].ratio || 1.5 }}
                  onClick={() => open({ photos, index: photos.indexOf(id) })}
                >
                  <Picture
                    id={id}
                    onRatio={
                      entries[id].version === undefined
                        ? undefined
                        : (ratio) => {
                            if (Math.abs((entries[id].ratio || 0) - ratio) > 0.005)
                              setRatios((prev) => (prev[id] === ratio ? prev : { ...prev, [id]: ratio }))
                          }
                    }
                  />
                </button>
              ))}
            </Track>
          ))
        )}
      </motion.main>
      <footer hidden={single}>
        <button className="play" aria-pressed={playing} onClick={() => setPlaying(!playing)}>
          <span className="circle">
            {playing ? <Pause size={14} fill="currentColor" /> : <Play size={13} fill="currentColor" />}
          </span>
          {playing ? 'Pause' : 'Autoplay'}
        </button>
        <div className="ruler" ref={ruler} aria-hidden="true" title="Drag to browse">
          <div className="ticks">
            {Array.from({ length: 75 }, (_, i) => (
              <i key={i} />
            ))}
          </div>
        </div>
        <div className="arrows">
          <button className="circle" aria-label="Scroll left" onClick={() => step.current(-1)}>
            <ArrowLeft />
          </button>
          <button className="circle" aria-label="Scroll right" onClick={() => step.current(1)}>
            <ArrowRight />
          </button>
        </div>
      </footer>
    </>
  )
}
