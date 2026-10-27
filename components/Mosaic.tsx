'use client'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Lightbox, type Labels } from '@/components/Lightbox'
import { Photo } from '@/components/Photo'
import { setGel } from '@/lib/gel'
import type { Photo as P } from '@/lib/sets'

type Phase = 'pending' | 'intro' | 'settling' | 'done'
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const T = (dx: number, dy: number, s: number) => `translate(${dx}px, ${dy}px) scale(${s})`
// Scattered like prints tossed on a table: fixed per index (the photos themselves are shuffled).
const scatter = (i: number) => ({ '--r': `${((i * 37) % 11) - 5}deg`, '--x': `${((i * 53) % 13) - 6}vw`, '--y': `${((i * 29) % 9) - 4}vh` })

const PHONE = '(max-width: 767px)' // phones get four shorter rows instead of three
// Each row is its photos twice over; it drifts within a copy-width window centered on the seam
// between the two and wraps. A third copy used to give a drag past either edge somewhere to land,
// but rows no longer scroll by hand, so it was dead weight (never intersected the wrap window).
const COPIES = 2
const SPEEDS = [26, 21, 31, 24] // px per second, per row: never quite in step, so their gaps never line up for long
const DEALT = 14 // prints flicked onto the screen in the intro
// Fisher-Yates: a new order every time the mosaic mounts.
const shuffle = <X,>(a: X[]) => {
  const b = [...a]
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]]
  }
  return b
}

// Once per page load: coming back from another page skips the intro.
let introPlayed = false

// Width of one copy of a row: from the first photo of one copy to the first of the next (so it
// includes the gap between copies, which scrollWidth / 3 would get wrong by a third of a gap).
const period = (row: HTMLElement) => {
  const f = row.querySelectorAll<HTMLElement>('figure')
  return f[f.length / COPIES].offsetLeft - f[0].offsetLeft
}

// A fresh random order on every visit, hero included. The server renders the folder's order (it
// can't shuffle per visit: the page is static); it's reshuffled before anything shows.
// Opening sequence, on every page load: every main photo is dealt onto the screen like a stack
// of prints, fast; the last one lands, fills the room, then settles into the top row while the
// rows slide in. Rows then drift on their own in alternating directions, forever (visitors can't
// scroll them); tap a photo to open it, and it grows out of its tile and shrinks back into it.
export function Mosaic({ photos: initial, title, alt, label, labels }: {
  photos: P[]
  title: string
  alt: string
  label: string
  labels: Labels
}) {
  const [photos, setPhotos] = useState(initial)
  useLayoutEffect(() => setPhotos(shuffle(initial)), [initial])
  const [phase, setPhase] = useState<Phase>('pending')
  const [dealing, setDealing] = useState(false) // the intro's overlay; outlives 'settling' by a beat
  const [open, setOpen] = useState<number | null>(null)
  const rowRefs = useRef<(HTMLDivElement | null)[]>([])
  const deal = useRef<HTMLDivElement>(null)
  const hero = useRef<HTMLImageElement>(null)
  const section = useRef<HTMLElement>(null)
  // How far each row's track has slid (px): the drift is a transform, so it's sub-pixel smooth.
  const pos = useRef<number[]>([])
  const opened = useRef(open)
  opened.current = open
  // The server can't know the screen, so it renders three rows; a phone switches to four before
  // anything shows (the mosaic stays hidden until its intro starts).
  const [n, setN] = useState(3)
  useLayoutEffect(() => {
    const mq = matchMedia(PHONE)
    const pick = () => setN(mq.matches ? 4 : 3)
    pick()
    mq.addEventListener('change', pick)
    return () => mq.removeEventListener('change', pick)
  }, [])
  // In-app browsers (Instagram, TikTok) resize the page itself when their toolbar hides on scroll,
  // and svh follows along there. On touch screens the mosaic keeps the height it opened with and
  // only refits when the width changes (rotation), so scrolling never resizes the rows.
  useLayoutEffect(() => {
    const el = section.current!
    let w = 0
    const fit = () => {
      if (innerWidth === w && matchMedia('(pointer: coarse)').matches) return
      w = innerWidth
      el.style.setProperty('--mh', `${innerHeight}px`)
    }
    fit()
    addEventListener('resize', fit)
    return () => removeEventListener('resize', fit)
  }, [])
  const rows = Array.from({ length: n }, (_, k) => photos.map((p, i) => ({ p, i })).filter(({ i }) => i % n === k))
  // The prints dealt in the intro: spread across the whole folder, starting from its middle.
  // Photos next to each other are usually the same concert under the same light, so dealing the
  // first few straight after the hero would open and close the intro on near-identical shots.
  const m = Math.min(DEALT, photos.length - 1)
  const dealt = Array.from({ length: m }, (_, k) => photos[1 + Math.floor((((k + Math.ceil(m / 2)) % m) * (photos.length - 1)) / m)])

  const place = (k: number) => {
    const track = rowRefs.current[k]?.firstElementChild as HTMLElement | undefined
    if (track) track.style.transform = `translate3d(${-pos.current[k]}px, 0, 0)`
  }

  // Before paint: the hero in the middle of the top row.
  useLayoutEffect(() => {
    rowRefs.current.forEach((el, k) => {
      if (!el) return
      const W = period(el)
      if (k === 0) {
        const h = el.querySelectorAll<HTMLElement>('[data-hero]')[1] // the middle copy's
        pos.current[k] = h.offsetLeft + h.offsetWidth / 2 - el.clientWidth / 2
      } else {
        // The lower rows start staggered, like bricks, so their gaps don't line up.
        const first = el.querySelector<HTMLElement>('figure')!
        pos.current[k] = W + first.offsetWidth * [0, 0.5, 0.1, 0.75][k]
      }
      place(k)
    })
  }, [n, photos])

  // Decide once whether to play the intro, but only once a phone has switched to its four rows and
  // the photos are shuffled: measuring the hero's tile before that would aim the landing wrong.
  useEffect(() => {
    if (phase !== 'pending' || photos === initial || (matchMedia(PHONE).matches ? 4 : 3) !== n) return
    if (introPlayed || scrollY > innerHeight / 2 || photos.length < 2) return setPhase('done')
    setDealing(true)
    setPhase('intro')
  }, [photos, initial, n, phase])
  useEffect(() => { if (phase === 'done') introPlayed = true }, [phase])

  // The choreography. Any wheel, touch, key or click skips straight to the rows.
  const playing = phase === 'intro' || phase === 'settling'
  useEffect(() => {
    if (!playing) return
    let cancelled = false
    const skip = () => { cancelled = true; setDealing(false); setPhase('done') }
    const events = ['wheel', 'touchstart', 'keydown', 'pointerdown'] as const
    events.forEach((e) => addEventListener(e, skip, { once: true, passive: true }))

    const run = async () => {
      // Whichever copy of the hero's tile is nearest the middle of the screen.
      const heroTile = () => [...rowRefs.current[0]!.querySelectorAll<HTMLElement>('[data-hero]')].reduce((a, b) => {
        const mid = (f: HTMLElement) => { const q = f.getBoundingClientRect(); return Math.abs(q.left + q.width / 2 - innerWidth / 2) }
        return mid(b) < mid(a) ? b : a
      })
      // The flying print's box always has the photo's own proportions, placed by the tile's center
      // and height only. A tile measured mid-change (a phone switching from three rows to four)
      // can be the wrong shape for a moment, and a print cut to that shape lands cropped.
      const AR = photos[0].w / photos[0].h
      const at = (q: DOMRect) => ({ x: q.left + q.width / 2, y: q.top + q.height / 2, h: q.height })
      const seen = () => heroTile().querySelector('.photo')!.getBoundingClientRect() // the photo itself, not its tile
      const b = at(seen())
      const bw = b.h * AR
      const img = hero.current!
      Object.assign(img.style, { left: `${b.x - bw / 2}px`, top: `${b.y - b.h / 2}px`, width: `${bw}px`, height: `${b.h}px` })
      const onto = (q: ReturnType<typeof at>) => T(q.x - b.x, q.y - b.y, q.h / b.h) // the print laid over tile q
      const dx = innerWidth / 2 - b.x
      const dy = innerHeight / 2 - b.y
      // Dealt at the other prints' size (globals.css .print: 46% of the height and at most 80% of the
      // width, 36% and 66% on phones), then grown to most of the screen without ever filling it:
      // the largest size that fits whole, or 94% of the size that covers it if that's smaller. A
      // phone's tall screen leaves a photo that fits whole small, so there it grows past the sides.
      const phone = matchMedia(PHONE).matches
      const [ph, pw] = phone ? [0.36, 0.66] : [0.46, 0.8]
      const sPrint = Math.min((innerHeight * ph) / b.h, (innerWidth * pw) / bw)
      const fit = Math.min(innerWidth / bw, innerHeight / b.h)
      const fill = Math.max(innerWidth / bw, innerHeight / b.h)
      const sCover = Math.max(sPrint, Math.min((phone ? 1.3 : 1) * fit, 0.94 * fill))

      const imgs = [...deal.current!.querySelectorAll('img')]
      await Promise.race([Promise.all(imgs.map((i) => i.decode().catch(() => {}))), wait(1500)])
      if (cancelled) return

      const prints = [...deal.current!.querySelectorAll<HTMLElement>('.print:not(.print-hero)')]
      const mid = (prints.length - 1) / 2 || 1
      for (const [i, el] of prints.entries()) {
        if (cancelled) return
        deal.current!.style.setProperty('--top', `${i}`) // each new print on top dims the ones under it a step more
        el.classList.add('is-in')
        await wait(38 + 86 * ((i - mid) / mid) ** 2 + 48 * Math.max(0, (i - mid) / mid) ** 3) // accelerate, then brake a touch harder: a motor drive winding down
      }
      deal.current!.style.setProperty('--top', `${prints.length}`) // the hero dims them once more
      img.animate([{ opacity: 0, transform: T(dx, dy, sPrint * 1.15) }, { opacity: 1, transform: T(dx, dy, sPrint) }],
        { duration: 256, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'forwards' })
      await wait(380)
      if (cancelled) return

      const zoom = img.animate([{ transform: T(dx, dy, sPrint) }, { transform: T(dx, dy, sCover) }],
        { duration: 694, easing: 'cubic-bezier(.76,0,.24,1)', fill: 'forwards' })
      await wait(250) // the other prints fade partway into the zoom, gone before the hero peaks
      if (cancelled) return
      deal.current!.classList.add('is-landing')
      await zoom.finished
      await wait(219)
      if (cancelled) return

      // Aim the landing at where the tile is now, not where it was when the intro began: anything
      // that shifted the layout since (fonts, styles, the switch to phone rows) would otherwise
      // land the hero beside its tile.
      const now = at(seen())
      const land = onto(now)
      setPhase('settling')
      // The print's shadow fades as it settles: its tile has none, and the swap would drop it at once.
      const shade = getComputedStyle(img).boxShadow
      const settle = img.animate([{ transform: T(dx, dy, sCover), boxShadow: shade }, { transform: land, boxShadow: shade.replace(/rgba?\([^)]*\)/, 'rgba(0, 0, 0, 0)') }],
        { duration: 855, easing: 'cubic-bezier(.32,.72,0,1)', fill: 'forwards' }).finished
      // The curve has a long tail: by now the hero looks landed, so the rows start sliding in
      // around it while it finishes; the overlay goes once it's exactly in place.
      await wait(323)
      if (cancelled) return
      setPhase('done')
      await settle
      // One last look before handing over: if the tile has moved or resized since (anything that
      // shifted the layout), glide onto it rather than letting the swap snap.
      const end = at(seen())
      if (Math.abs(end.x - now.x) + Math.abs(end.y - now.y) + Math.abs(end.h - now.h) > 1)
        await img.animate([{ transform: land }, { transform: onto(end) }], { duration: 209, easing: 'cubic-bezier(.32,.72,0,1)', fill: 'forwards' }).finished
      // Cross-fade into the tile (shown underneath only now: on a phone the hero rises from below, so
      // a tile shown any sooner peeks out above it) rather than swapping in one frame, so any
      // difference between the two (resolution, a pixel of position) melts instead of snapping.
      deal.current!.classList.add('is-landed')
      await img.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 266, easing: 'ease-out', fill: 'forwards' }).finished
      setDealing(false)
    }
    run().catch(() => {}) // animations reject if the intro is skipped mid-flight
    return () => { cancelled = true; events.forEach((e) => removeEventListener(e, skip)) }
  }, [playing])

  // The drift: every frame each row's track slides a little, wrapping within its copies (every copy
  // looks the same, so jumping one is invisible). It pauses while a photo is open, so the photo can
  // shrink back into its tile. It waits for the intro's hero to finish landing (moving its tile
  // sooner makes the handoff jump), then eases up to speed.
  useEffect(() => {
    if (phase !== 'done' || dealing) return
    const els = rowRefs.current.filter(Boolean) as HTMLDivElement[]
    const widths = els.map(period)

    let raf = 0, last = performance.now()
    const start = last
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop)
      const ease = Math.min(1, (now - start) / 1500)
      const dt = Math.min(0.05, (now - last) / 1000) * ease * ease
      last = now
      if (opened.current !== null) return
      els.forEach((el, k) => {
        // Rows resize with the screen (a window resize, a phone rotating): keep each row on the
        // same photo by scaling its offset, or it wraps at the old width and the rows jump.
        const W = period(el)
        if (W !== widths[k]) { pos.current[k] *= W / widths[k]; widths[k] = W }
        let x = pos.current[k] + SPEEDS[k] * dt * (k % 2 ? -1 : 1)
        if (x < W * 0.5) x += W
        else if (x > W * 1.5) x -= W
        pos.current[k] = x
        place(k)
      })
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [phase, dealing, n])

  // The photo passing the middle of the middle row tints the room. Set up on mount, so its first
  // recolor (which restyles the page) isn't at the same moment the drift starts.
  useEffect(() => {
    const row = rowRefs.current[1] // second from the top
    if (!row) return
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting && opened.current === null) setGel(photos[Number((e.target as HTMLElement).dataset.i)].gel)
    }, { root: row, rootMargin: '0px -49.5% 0px -49.5%' })
    row.querySelectorAll('figure').forEach((f) => io.observe(f))
    return () => io.disconnect()
  }, [photos, n])

  // The tile an open photo grows from and shrinks back into: the on-screen copy nearest the middle.
  const tile = (i: number) => {
    let best: HTMLElement | null = null, far = Infinity
    section.current?.querySelectorAll<HTMLElement>(`figure[data-i="${i}"]`).forEach((f) => {
      const r = f.getBoundingClientRect()
      if (r.right < 0 || r.left > innerWidth || r.bottom < 0 || r.top > innerHeight) return
      const d = Math.abs(r.left + r.width / 2 - innerWidth / 2)
      if (d < far) { far = d; best = f }
    })
    return best
  }

  return (
    <section ref={section} className={`mosaic is-${phase}`} aria-label={label} style={{ '--rows': n } as React.CSSProperties}>
      <h1 className="sr-only">{title}</h1>
      {rows.map((row, k) => (
        <div
          key={k}
          ref={(el) => { rowRefs.current[k] = el }}
          className="mrow"
          onDragStart={(e) => e.preventDefault()}
        >
          <div className="mtrack">
          {Array.from({ length: COPIES }, (_, c) =>
            row.map(({ p, i }, j) => (
              <figure
                key={`${c}-${p.id}`}
                data-i={i}
                data-hero={i === 0 ? '' : undefined}
                style={{ '--ar': p.w / p.h, '--j': j } as React.CSSProperties}
                aria-hidden={c !== 1 || undefined}
                tabIndex={c === 1 ? 0 : -1}
                onKeyDown={(e) => e.key === 'Enter' && setOpen(i)}
                onClick={() => setOpen(i)}
              >
                <Photo p={p} alt={alt} sizes="(min-width: 768px) 27vw, 66vw" priority={c === 1 && j < 5} eager={c === 1} />
              </figure>
            )),
          )}
          </div>
        </div>
      ))}
      <Lightbox photos={photos} alt={alt} index={open} onIndex={setOpen} labels={labels} origin={tile} />

      {dealing && (
        <div ref={deal} className="deal" aria-hidden>
          {dealt.map((p, i) => (
            <img key={p.id} className="print" src={`/photos/${p.id}/${p.widths[0]}.webp`} alt="" style={{ ...scatter(i), '--ar': p.w / p.h, '--i': i } as React.CSSProperties} />
          ))}
          <img
            ref={hero}
            className="print print-hero"
            src={`/photos/${photos[0].id}/${photos[0].widths[0]}.webp`}
            srcSet={photos[0].widths.map((w) => `/photos/${photos[0].id}/${w}.webp ${w}w`).join(', ')}
            sizes="100vw"
            alt=""
          />
        </div>
      )}
    </section>
  )
}
