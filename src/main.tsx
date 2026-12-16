import { useContext, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Maximize, Minimize, SlidersHorizontal, ChevronDown, Check } from 'lucide-react'
import '@fontsource-variable/manrope'
import './style.css'
import { Collection, loadCollection } from './collection'
import { Gallery, type Selection } from './Gallery'
import { Viewer } from './Viewer'

function Mark() {
  return (
    <svg width="33" height="33" viewBox="-17 -17 34 34" aria-hidden="true">
      {Array.from({ length: 16 }, (_, i) => (
        <path
          key={i}
          d="M-1.7 -16H1.6L4.1 -5.2L2 -4.2Z"
          fill="currentColor"
          transform={'rotate(' + i * 22.5 + ')'}
        />
      ))}
    </svg>
  )
}

function App() {
  const { all, categories, partial } = useContext(Collection)
  const [albumView, setAlbumView] = useState(false)
  const [filter, setFilter] = useState('')
  const [menu, setMenu] = useState(false)
  const [full, setFull] = useState(false)
  const [viewer, show] = useState<Selection | null>(null)
  const reduced = !!useReducedMotion()
  const filters = useRef<HTMLDivElement>(null)
  const positions = useRef<Record<string, { current: number }>>({})
  const mode = albumView ? 'albums' : filter || 'all'
  const photos = filter && Object.hasOwn(categories, filter) ? categories[filter] : all
  useEffect(() => {
    const sync = () => setFull(!!document.fullscreenElement)
    const outside = (e: PointerEvent) => {
      if (!filters.current?.contains(e.target as Node)) setMenu(false)
    }
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && menu) {
        setMenu(false)
        filters.current?.querySelector('button')?.focus()
      }
    }
    document.addEventListener('fullscreenchange', sync)
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('fullscreenchange', sync)
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [menu])
  return (
    <>
      {partial && (
        <span role="status" className="partial">
          Some collections are temporarily unavailable
        </span>
      )}
      <header>
        <h1>
          <Mark />
          Halflight
        </h1>
        <nav aria-label="Browse">
          {['All Photos', 'Albums'].map((label, i) => (
            <button
              key={label}
              aria-pressed={albumView === !!i}
              onClick={() => {
                if (!i && !albumView) setFilter('')
                setAlbumView(!!i)
                setMenu(false)
              }}
            >
              {albumView === !!i && (
                <motion.span layoutId="dot" transition={{ duration: reduced ? 0 : 0.3 }} />
              )}
              {label}
            </button>
          ))}
        </nav>
        <div className="tools">
          <div
            className="filters"
            ref={filters}
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget)) setMenu(false)
            }}
          >
            <button
              aria-label={filter && !albumView ? 'Categories, ' + filter : 'Categories'}
              aria-expanded={menu}
              onClick={() => setMenu(!menu)}
              className={filter && !albumView ? 'filtered' : ''}
            >
              <SlidersHorizontal size={16} />
              <span>{albumView || !filter ? 'Categories' : filter}</span>
              <ChevronDown size={15} />
            </button>
            <AnimatePresence>
              {menu && (
                <motion.div
                  className="menu"
                  initial={{ opacity: 0, y: -5 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -5 }}
                  transition={{ duration: reduced ? 0 : 0.16 }}
                >
                  {['', ...Object.keys(categories)].map((name) => (
                    <button
                      key={name}
                      onClick={() => {
                        setAlbumView(false)
                        setFilter(name)
                        setMenu(false)
                        filters.current?.querySelector('button')?.focus()
                      }}
                    >
                      {name || 'All Photos'}
                      {name === filter && !albumView && <Check size={15} />}
                      <small>{(categories[name] || all).length}</small>
                    </button>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          {document.fullscreenEnabled && (
            <button
              className="expand"
              aria-label={full ? 'Exit fullscreen' : 'Enter fullscreen'}
              onClick={() =>
                full ? document.exitFullscreen() : document.documentElement.requestFullscreen()
              }
            >
              {full ? <Minimize size={19} /> : <Maximize size={19} />}
            </button>
          )}
        </div>
      </header>
      <AnimatePresence mode="wait" initial={false}>
        <Gallery
          key={mode}
          photos={photos}
          albumView={albumView}
          reduced={reduced}
          blocked={!!viewer || menu}
          distance={(positions.current[mode] ??= { current: 0 })}
          show={(s) => show({ ...s, album: s.album || filter })}
        />
      </AnimatePresence>
      <AnimatePresence>
        {viewer && <Viewer selection={viewer} close={() => show(null)} reduced={reduced} />}
      </AnimatePresence>
    </>
  )
}

const root = createRoot(document.getElementById('root')!)
async function start() {
  root.render(
    <div className="loading" role="status">
      Loading photographs…
    </div>,
  )
  try {
    const library = await loadCollection()
    if (library.all.length) {
      root.render(
        <Collection.Provider value={library}>
          <App />
        </Collection.Provider>,
      )
      return
    }
    root.render(
      <div className="loading">
        No photographs available yet. <button onClick={start}>Refresh</button>
      </div>,
    )
  } catch {
    root.render(
      <div className="loading">
        Unable to load photographs. <button onClick={start}>Try again</button>
      </div>,
    )
  }
}
start()
