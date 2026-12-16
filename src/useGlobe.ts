import { useLayoutEffect, useRef } from 'react'
import { animate, motionValue } from 'motion'
import { particleRenderer } from './globe'

export function useGlobe(id: string, reduced: boolean) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const image = useRef<HTMLImageElement>(null)
  const renderer = useRef<ReturnType<typeof particleRenderer>>(null)
  const hold = useRef((_: boolean) => {})

  useLayoutEffect(
    () => () => {
      renderer.current?.dispose()
      renderer.current = null
    },
    [],
  )

  useLayoutEffect(() => {
    const surface = canvas.current!
    const picture = image.current!
    if (reduced) {
      surface.style.opacity = '0'
      return
    }

    let active = true
    let held = false
    let frame = 0
    let ready = false
    const amount = motionValue(1)
    const resize = new ResizeObserver(() => {
      if (ready) renderer.current?.resize(picture.clientWidth, picture.clientHeight)
    })

    function render(time: number) {
      const value = amount.get()
      if (value <= 0 && !held) {
        surface.style.opacity = '0'
        frame = 0
        return
      }
      // Let the real, accessible image take over as the last grains line up.
      surface.style.opacity = String(Math.min(1, value / 0.065))
      renderer.current!.draw(value, time / 1000)
      frame = requestAnimationFrame(render)
    }

    function morph(intoGlobe: boolean, delay = 0) {
      animate(amount, intoGlobe ? 1 : 0, {
        type: 'spring',
        stiffness: intoGlobe ? 128 : 76,
        damping: intoGlobe ? 20 : 17,
        restDelta: 0.001,
        restSpeed: 0.005,
        delay,
      })
      if (!frame) frame = requestAnimationFrame(render)
    }

    const fallback = () => {
      hold.current = () => {}
      active = false
      cancelAnimationFrame(frame)
      amount.stop()
      surface.style.opacity = '0'
    }

    async function prepare() {
      surface.style.opacity = '1'
      await picture.decode()
      // Navigation can change the selection while an earlier photo is decoding.
      if (!active) return
      const gpu = (renderer.current ??= particleRenderer(surface))
      if (!gpu) return fallback()
      gpu.prepare(picture)
      gpu.resize(picture.clientWidth, picture.clientHeight)
      resize.observe(picture)
      resize.observe(surface)
      ready = true
      morph(held, held ? 0 : 0.42)
    }

    hold.current = (down) => {
      if (held === down) return
      held = down
      if (ready) morph(down)
    }
    surface.addEventListener('webglcontextlost', fallback)
    prepare().catch(fallback)
    return () => {
      surface.removeEventListener('webglcontextlost', fallback)
      resize.disconnect()
      fallback()
    }
  }, [id, reduced])

  return { canvas, image, hold }
}
