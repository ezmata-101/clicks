import { useContext, useLayoutEffect, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { ArrowLeft, ArrowRight, X } from 'lucide-react'
import { useGlobe } from './useGlobe'
import { Collection, photoUrl } from './collection'
import type { Selection } from './Gallery'

export function Viewer({
  selection,
  close,
  reduced,
}: {
  selection: Selection
  close: () => void
  reduced: boolean
}) {
  const { photos, album } = selection
  const [index, setIndex] = useState(selection.index)
  const dialog = useRef<HTMLDialogElement>(null)
  const start = useRef<number | null>(null)
  const backdrop = useRef(false)
  const id = photos[index]
  const photo = useContext(Collection).photos[id]
  const { canvas, image, hold } = useGlobe(id, reduced)
  const timer = useRef<number | undefined>(undefined)
  function release() {
    clearTimeout(timer.current)
    hold.current(false)
  }
  function change(amount: number) {
    release()
    setIndex((i) => (i + amount + photos.length) % photos.length)
  }
  useLayoutEffect(() => {
    const node = dialog.current!
    node.showModal()
    window.addEventListener('blur', release)
    return () => {
      clearTimeout(timer.current)
      window.removeEventListener('blur', release)
      node.close()
    }
  }, [])
  return (
    <motion.dialog
      ref={dialog}
      aria-label={album || 'Photo viewer'}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: reduced ? 0 : 0.2 }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') change(-1)
        if (e.key === 'ArrowRight') change(1)
      }}
    >
      <div className="viewer-head">
        <span>{album || 'All Photos'}</span>
        <button aria-label="Close viewer" className="circle" onClick={close}>
          <X />
        </button>
      </div>
      <div
        className="canvas"
        onPointerDown={(e) => {
          backdrop.current = e.currentTarget === e.target
          start.current = e.clientX
          if (!backdrop.current && !reduced) {
            timer.current = window.setTimeout(() => hold.current(true), 150)
          }
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => {
          if (start.current !== null && Math.abs(e.clientX - start.current) > 12) release()
        }}
        onPointerCancel={release}
        onPointerUp={(e) => {
          release()
          if (start.current !== null && Math.abs(e.clientX - start.current) > 45)
            change(start.current > e.clientX ? 1 : -1)
          else if (backdrop.current && start.current !== null && Math.abs(e.clientX - start.current) < 5)
            close()
          start.current = null
        }}
      >
        <motion.img
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: reduced ? 0 : 0.2 }}
          ref={image}
          role={reduced ? undefined : 'button'}
          tabIndex={reduced ? undefined : 0}
          title={reduced ? undefined : 'Hold to form a particle globe'}
          aria-description={reduced ? undefined : 'Hold Space or Enter to form a particle globe.'}
          onKeyDown={(e) => {
            if (e.key === ' ' || e.key === 'Enter') {
              e.preventDefault()
              hold.current(true)
            }
          }}
          onKeyUp={release}
          onBlur={release}
          onContextMenu={(e) => {
            if ('pointerType' in e.nativeEvent && e.nativeEvent.pointerType === 'touch')
              e.preventDefault()
          }}
          key={id}
          draggable={false}
          src={photoUrl(id, photo, 1440)}
          onError={(e) => {
            e.currentTarget.alt = 'Photograph unavailable'
          }}
          alt={photo.alt}
        />
        <canvas className="particles" ref={canvas} aria-hidden="true" />
      </div>
      <div className="viewer-foot">
        {photo.credit ? (
          <a href={photo.url} target="_blank" rel="noreferrer">
            @{photo.credit} <span>/ Unsplash</span>
          </a>
        ) : (
          <span className="caption">{photo.alt}</span>
        )}
        <span aria-live="polite" className="counter">
          {String(index + 1).padStart(2, '0')} <span>/ {String(photos.length).padStart(2, '0')}</span>
        </span>
        <div className="arrows" hidden={photos.length === 1}>
          <button className="circle" aria-label="Previous photo" onClick={() => change(-1)}>
            <ArrowLeft />
          </button>
          <button className="circle" aria-label="Next photo" onClick={() => change(1)}>
            <ArrowRight />
          </button>
        </div>
      </div>
    </motion.dialog>
  )
}
