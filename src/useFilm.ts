import { useLayoutEffect, useRef } from 'react'

type Options = {
  playing: boolean
  reduced: boolean
  stop: () => void
  blocked: boolean
  albumView: boolean
  triple: boolean
  distance: { current: number }
}

export function useFilm(options: Options) {
  const stage = useRef<HTMLElement>(null)
  const ruler = useRef<HTMLDivElement>(null)
  const step = useRef((_: number) => {})
  const actions = useRef(options)
  const wake = useRef(() => {})
  useLayoutEffect(() => {
    actions.current = options
  })

  const { distance, albumView, playing, blocked, reduced, triple } = options
  useLayoutEffect(() => {
    if (playing) wake.current()
  }, [playing])
  useLayoutEffect(() => {
    const container = stage.current!
    const scale = ruler.current!
    const tracks = Array.from(container.querySelectorAll<HTMLElement>('.track'))
    if (container.classList.contains('single')) return
    let target = distance.current
    let frame = 0,
      previous = 0
    let drag:
      | {
          id: number
          x: number
          y: number
          time: number
          speed: number
          scrub: boolean
          axis?: 'x' | 'y'
        }
      | undefined
    let moved = false
    // Measure only on resize. Each track contains identical runs for seamless wrapping.
    function measure() {
      return tracks.map((track, index) => {
        const length = parseFloat(getComputedStyle(track.firstElementChild!).width)
        const origin = albumView
          ? (container.clientWidth - track.querySelector('button')!.offsetWidth) / 2
          : container.clientWidth *
            (tracks.length === 3 ? [0.07, 0.19, -0.045][index] : index ? 0.19 : 0.095)
        return { track, length, origin, rate: [1, 0.79, 1.12][index] }
      })
    }
    let layout = measure()
    function paint() {
      layout.forEach(({ track, length, origin, rate }) => {
        if (!length) return
        const offset = (((distance.current * rate - origin) % length) + length) % length
        track.style.transform = 'translate3d(' + -offset + 'px,0,0)'
      })
      scale.style.setProperty('--shift', -((distance.current / 9) % 40) + 'px')
    }
    function tick(time: number) {
      frame = 0
      const dt = Math.min(48, time - previous || 16)
      previous = time
      if (actions.current.blocked) return
      const auto = actions.current.playing && !drag && !document.hidden
      if (auto) target += dt * 0.04
      const delta = target - distance.current
      distance.current +=
        reduced || Math.abs(delta) < 0.1 ? delta : delta * (1 - Math.exp(-dt / (drag ? 28 : 115)))
      paint()
      if (auto || distance.current !== target) request()
    }
    function request() {
      if (!frame) frame = requestAnimationFrame(tick)
    }
    function advance(dir: number) {
      actions.current.stop()
      const amount = albumView
        ? layout[0].length / tracks[0].firstElementChild!.childElementCount
        : Math.min(container.clientWidth * 0.78, Math.max(260, container.clientHeight * 0.61))
      target += dir * amount
      request()
    }
    step.current = advance
    function key(e: KeyboardEvent) {
      if (actions.current.blocked || e.altKey || e.metaKey || e.ctrlKey) return
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault()
        advance(e.key === 'ArrowLeft' ? -1 : 1)
      }
    }
    function wheel(e: WheelEvent) {
      if (actions.current.blocked || e.ctrlKey) return
      e.preventDefault()
      actions.current.stop()
      const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY
      target += d * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? container.clientWidth : 1)
      request()
    }
    function down(e: PointerEvent) {
      if (actions.current.blocked || !e.isPrimary || e.button !== 0) return
      moved = false
      target = distance.current
      drag = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        speed: 0,
        time: e.timeStamp,
        scrub: scale.contains(e.target as Node),
      }
    }
    function move(e: PointerEvent) {
      if (!drag || e.pointerId !== drag.id) return
      const dx = drag.x - e.clientX,
        dy = drag.y - e.clientY
      if (!drag.axis) {
        if (Math.hypot(dx, dy) < 5) return
        drag.axis = !drag.scrub && Math.abs(dx) < Math.abs(dy) ? 'y' : 'x'
        moved = true
        actions.current.stop()
        const root = drag.scrub ? scale : container
        root.setPointerCapture(e.pointerId)
        root.classList.add('moving')
      }
      const delta = drag.scrub ? dx * 5 : drag.axis === 'y' ? dy : dx
      drag.speed = 0.6 * drag.speed + (0.4 * delta) / Math.max(5, e.timeStamp - drag.time)
      drag.x = e.clientX
      drag.y = e.clientY
      drag.time = e.timeStamp
      target += delta
      request()
    }
    function up(e: PointerEvent) {
      if (!drag || e.pointerId !== drag.id) return
      if (drag.axis && !reduced && e.type === 'pointerup' && e.timeStamp - drag.time < 90)
        target += Math.max(-4, Math.min(4, drag.speed)) * 180
      if (!drag.axis && drag.scrub && e.type === 'pointerup') {
        const rect = scale.getBoundingClientRect()
        actions.current.stop()
        target += (e.clientX - rect.left - rect.width / 2) * 5
      }
      drag = undefined
      container.classList.remove('moving')
      scale.classList.remove('moving')
      request()
    }
    function preventClick(e: MouseEvent) {
      if (moved && e.detail) {
        e.stopPropagation()
        e.preventDefault()
      }
    }
    const resize = new ResizeObserver(() => {
      layout = measure()
      paint()
    })
    resize.observe(container)
    tracks.forEach((track) => resize.observe(track.firstElementChild!))
    // Decode the next frames before the strip brings them into view.
    const nearby = new IntersectionObserver(
      (entries, observer) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue
          const image = entry.target as HTMLImageElement
          image.loading = 'eager'
          observer.unobserve(image)
        }
      },
      { root: container, rootMargin: '0px 360px' },
    )
    container.querySelectorAll('img').forEach((img) => nearby.observe(img))
    // Keep off-screen copies out of the keyboard sequence.
    const visible = new IntersectionObserver(
      (entries) =>
        entries.forEach(({ target, intersectionRatio }) => {
          const button = target as HTMLButtonElement
          button.tabIndex = intersectionRatio > 0.48 ? 0 : -1
          button.inert = intersectionRatio === 0
        }),
      { root: container, threshold: [0, 0.48, 0.5] },
    )
    container.querySelectorAll('button').forEach((b) => visible.observe(b))
    const events = new AbortController()
    const { signal } = events
    for (const el of [container, scale]) el.addEventListener('pointerdown', down, { signal })
    window.addEventListener('wheel', wheel, { signal, passive: false })
    window.addEventListener('keydown', key, { signal })
    window.addEventListener('pointermove', move, { signal })
    window.addEventListener('pointerup', up, { signal })
    window.addEventListener('pointercancel', up, { signal })
    container.addEventListener('click', preventClick, { capture: true, signal })
    paint()
    wake.current = request
    if (actions.current.playing) request()
    return () => {
      events.abort()
      cancelAnimationFrame(frame)
      resize.disconnect()
      visible.disconnect()
      nearby.disconnect()
    }
  }, [distance, albumView, reduced, blocked, triple])
  return { stage, ruler, step }
}
