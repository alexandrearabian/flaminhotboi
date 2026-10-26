import Link from 'next/link'
import { GALLERY_SIZES, Photo } from '@/components/Photo'
import { WarmUp } from '@/components/WarmUp'
import type { Set } from '@/lib/sets'

// One concert in the Work grid: its cover in a square, its name in the square beside it (level
// with the cover's bottom edge, a small number before it). On hover, two more photos from the set
// fan out from behind the cover, passing under the name.
export function SetTile({ set, href, label, alt }: { set: Set; href: string; label: string; alt: string }) {
  const peek = set.photos.filter((p) => p.id !== set.cover.id).slice(0, 2)
  return (
    <li className="tile" data-gel={set.cover.gel}>
      <Link href={href} className="tile-link">
        <div className="tile-photo">
          {peek.map((p, k) => (
            <img key={p.id} className="tile-peek" style={{ '--k': k } as React.CSSProperties} src={`/photos/${p.id}/${p.widths[0]}.webp`} alt="" loading="lazy" decoding="async" />
          ))}
          <Photo p={set.cover} alt={alt} sizes="(min-width: 1280px) 16vw, (min-width: 768px) 23vw, 46vw" />
        </div>
        <div className="tile-text">
          <span className="tile-label">{label}</span>
          <h2 className="tile-name">{set.artist}</h2>
        </div>
      </Link>
      {/* Its page opens on the cover, large: have it ready. */}
      <WarmUp photos={[set.cover]} sizes={GALLERY_SIZES} />
    </li>
  )
}
