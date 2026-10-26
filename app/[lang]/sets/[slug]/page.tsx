import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { SetGallery } from '@/components/SetGallery'
import { SetTile } from '@/components/SetTile'
import { details, t, type Lang } from '@/lib/i18n'
import { sets } from '@/lib/sets'

type Params = { params: Promise<{ lang: string; slug: string }> }

export const dynamicParams = false
export const generateStaticParams = () => sets.map((s) => ({ slug: s.slug }))

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params
  const s = sets.find((x) => x.slug === slug)
  if (!s) return {}
  return {
    title: s.artist,
    description: details(s).join(', ') || s.artist,
    openGraph: { images: [`/photos/${s.cover.id}/${s.cover.widths.at(-2) ?? s.cover.widths[0]}.webp`] },
  }
}

export default async function SetPage({ params }: Params) {
  const { lang: l, slug } = await params
  const lang = l as Lang
  const i = sets.findIndex((x) => x.slug === slug)
  if (i < 0) notFound()
  const set = sets[i]
  const next = sets[(i + 1) % sets.length]
  const tr = t[lang]
  const alt = tr.liveAt(set.artist, set.venue)
  // Cover first, then the rest in filename order: the set, track by track.
  const photos = [set.cover, ...set.photos.filter((p) => p.id !== set.cover.id)]

  return (
    <>
      <main id="main">
        <SetGallery
          photos={photos}
          alt={alt}
          title={set.artist}
          details={details(set)}
          back={{ href: `/${lang}/work`, label: tr.allSets }}
          labels={{ prev: tr.prev, next: tr.next, close: tr.close }}
        />
        {next !== set && (
          <section className="sets-next" aria-label={tr.nextSet}>
            <ul className="tiles">
              <SetTile set={next} href={`/${lang}/sets/${next.slug}`} label={`${tr.nextSet} →`} alt={tr.liveAt(next.artist, next.venue)} />
            </ul>
          </section>
        )}
      </main>
    </>
  )
}
