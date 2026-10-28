'use client'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { Lightbox, type Labels } from '@/components/Lightbox'
import { GALLERY_SIZES, Photo } from '@/components/Photo'
import { WarmUp } from '@/components/WarmUp'
import { setGel } from '@/lib/gel'
import type { Photo as P } from '@/lib/sets'

const nn = (i: number) => String(i).padStart(2, '0')

// Set pages, laid out like a printed editorial: the band's name large beside one photo, and every
// photo of the set small and numbered along the bottom. Tap a thumbnail (or swipe the photo, or use
// the arrow keys) to change the photo; tap the photo to open it full screen.
export function SetGallery({ photos, alt, title, details, back, labels }: {
  photos: P[]
  alt: string
  title: string
  details: string[]
  back: { href: string; label: string }
  labels: Labels
}) {
  const [active, setActive] = useState(0)
  const [open, setOpen] = useState<number | null>(null)
  const main = useRef<HTMLElement>(null)
  const strip = useRef<HTMLOListElement>(null)
  const down = useRef<number | null>(null)
  const drag = useRef<{ x: number; left: number; moved: boolean } | null>(null)
  const go = (i: number) => setActive(Math.max(0, Math.min(photos.length - 1, i)))

  useEffect(() => setGel(photos[active].gel), [photos, active])

  // Keep the current thumbnail in view (scrolling the strip only, never the page).
  useEffect(() => {
    const s = strip.current!
    const el = s.children[active] as HTMLElement
    s.scrollTo({ left: el.offsetLeft + el.offsetWidth / 2 - s.clientWidth / 2, behavior: 'smooth' })
  }, [active])

  // The keyboard's arrow keys step through the set from anywhere on the page (the open photo
  // handles its own).
  useEffect(() => {
    if (open !== null) return
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || (e.target as HTMLElement).closest('input, textarea, select')) return
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
      e.preventDefault()
      go(active + (e.key === 'ArrowRight' ? 1 : -1))
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  })

  const p = photos[active]
  return (
    <section className="setv">
      <div className="setv-head">
        <Link href={back.href} className="back">← {back.label}</Link>
        <div>
          <h1 className="setv-name display-xl">{title}</h1>
          {details.length > 0 && <p className="setv-details">{details.join('   ')}</p>}
        </div>
      </div>

      {/* A swipe steps through the set; a tap opens the photo. */}
      <figure
        ref={main}
        key={p.id}
        className="setv-main"
        style={{ '--ar': p.w / p.h } as React.CSSProperties}
        tabIndex={0}
        onKeyDown={(e) => e.key === 'Enter' && setOpen(active)}
        onPointerDown={(e) => { down.current = e.clientX }}
        onPointerUp={(e) => {
          if (down.current === null) return
          const dx = e.clientX - down.current
          down.current = null
          if (Math.abs(dx) > 50) go(active + (dx < 0 ? 1 : -1))
          else if (Math.abs(dx) < 8) setOpen(active)
        }}
        onDragStart={(e) => e.preventDefault()}
      >
        <Photo p={p} alt={alt} sizes={GALLERY_SIZES} priority />
      </figure>
      <WarmUp photos={photos.slice(active + 1, active + 3)} sizes={GALLERY_SIZES} />

      {/* With a mouse, holding either button and moving drags the strip sideways (touch and
          trackpads scroll it natively). The pointer is captured only once it has moved, so a plain
          click still lands on its thumbnail, and a drag's release clicks nothing. */}
      <ol
        ref={strip}
        className="setv-strip"
        aria-label={title}
        onPointerDown={(e) => {
          if (e.pointerType === 'mouse' && (e.button === 0 || e.button === 2)) drag.current = { x: e.clientX, left: e.currentTarget.scrollLeft, moved: false }
        }}
        onPointerMove={(e) => {
          const d = drag.current
          if (!d) return
          const dx = e.clientX - d.x
          if (!d.moved && Math.abs(dx) < 5) return
          if (!d.moved) { d.moved = true; e.currentTarget.setPointerCapture(e.pointerId) }
          e.currentTarget.scrollLeft = d.left - dx
        }}
        onPointerUp={() => { drag.current = null }}
        onPointerCancel={() => { drag.current = null }}
        onContextMenu={(e) => e.preventDefault()} // the right button drags here (macOS opens the menu on press)
      >
        {photos.map((q, i) => (
          <li key={q.id}>
            <button type="button" className="setv-thumb" aria-current={i === active || undefined} aria-label={`${i + 1} / ${photos.length}`} onClick={() => go(i)}>
              <span className="setv-num" aria-hidden>{nn(i + 1)}</span>
              <Photo p={q} alt="" sizes="6rem" />
            </button>
          </li>
        ))}
      </ol>

      {/* Stepping through the open photo moves the page along with it, so closing shrinks the
          photo back into the big one. */}
      <Lightbox
        photos={photos}
        alt={alt}
        index={open}
        onIndex={(i) => { setOpen(i); if (i !== null) setActive(i) }}
        labels={labels}
        origin={(i) => (i === active ? main.current?.querySelector<HTMLElement>('.photo') : null)}
      />
    </section>
  )
}
