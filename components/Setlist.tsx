'use client'
import { useEffect, useRef } from 'react'
import { SetTile } from '@/components/SetTile'
import { setGel } from '@/lib/gel'
import { t, type Lang } from '@/lib/i18n'
import type { Set } from '@/lib/sets'

// The concerts as a grid of tiles. The page takes the color of the tile crossing the middle of the
// screen as you scroll, or of the one under the pointer.
export function Setlist({ sets, lang }: { sets: Set[]; lang: Lang }) {
  const ref = useRef<HTMLElement>(null)

  useEffect(() => {
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) setGel((e.target as HTMLElement).dataset.gel!)
    }, { rootMargin: '-45% 0px -45% 0px' })
    ref.current!.querySelectorAll('.tile').forEach((el) => io.observe(el))
    return () => io.disconnect()
  }, [sets])

  return (
    <section id="work" className="sets" ref={ref}>
      <h1 className="sets-title display-xl">{t[lang].setlist}</h1>
      {sets.length === 0 && <p className="empty">{t[lang].empty}</p>}
      <ul
        className="tiles"
        onPointerOver={(e) => {
          const gel = (e.target as HTMLElement).closest<HTMLElement>('.tile')?.dataset.gel
          if (gel && e.pointerType === 'mouse') setGel(gel)
        }}
      >
        {sets.map((s, n) => (
          <SetTile key={s.slug} set={s} href={`/${lang}/sets/${s.slug}`} label={String(n + 1).padStart(2, '0')} alt={t[lang].liveAt(s.artist, s.venue)} />
        ))}
      </ul>
    </section>
  )
}
