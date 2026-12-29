import { getCache } from '@vercel/functions'
import data from '@/data/sets.json'
import { fingerprint, listFolders, openDrive } from '@/lib/drive.mjs'

// Runs every 15 minutes (vercel.json). If Drive no longer matches what this deployment was built
// from, rebuild the site. The schedule trigger makes it private: no public URL, no secret to check.
export async function POST() {
  const { list } = await openDrive(JSON.parse(process.env.GOOGLE_SA_JSON!))
  const live = fingerprint(await listFolders(list, process.env.DRIVE_ROOT_FOLDER_ID))
  if (live === (data as { fingerprint?: string }).fingerprint) return result('up to date')

  // One build per change per hour: a slow build isn't restarted, a failing one can't use up the daily deploys.
  const cache = getCache({ namespace: 'flaminhotboi-drive' })
  if (await cache.get(live)) return result('rebuild already requested')
  const res = await fetch(process.env.DEPLOY_HOOK_URL!, { method: 'POST' })
  if (!res.ok) throw new Error(`Deploy hook failed: ${res.status}`)
  await cache.set(live, true, { ttl: 3600 })
  return result('rebuild requested')
}

function result(status: string) {
  console.log(`Drive check: ${status}`)
  return Response.json({ status })
}
