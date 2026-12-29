// Google Drive access, shared by the build (scripts/sync-drive.mjs) and the change check
// (app/api/check-drive/route.ts) so both always see the same photos.
import { createHash, createSign } from 'node:crypto'

const FOLDER = 'application/vnd.google-apps.folder'

// Logs in with the service account; returns auth headers and a paginated `list(query)`.
export async function openDrive(sa) {
  const now = Math.floor(Date.now() / 1000)
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
  const unsigned = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/drive.readonly',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  })}`
  const jwt = `${unsigned}.${createSign('RSA-SHA256').update(unsigned).sign(sa.private_key, 'base64url')}`
  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt }),
  })
  if (!tokenRes.ok) throw new Error(`Google auth failed: ${tokenRes.status} ${await tokenRes.text()}`)
  const { access_token } = await tokenRes.json()
  const headers = { Authorization: `Bearer ${access_token}` }

  async function list(q) {
    const files = []
    let pageToken = ''
    do {
      const params = new URLSearchParams({
        q: `${q} and trashed=false`,
        fields: 'nextPageToken,files(id,name,mimeType,md5Checksum,createdTime)',
        pageSize: '1000',
        supportsAllDrives: 'true',
        includeItemsFromAllDrives: 'true',
        ...(pageToken && { pageToken }),
      })
      const res = await fetch(`https://www.googleapis.com/drive/v3/files?${params}`, { headers })
      if (!res.ok) throw new Error(`Drive list failed: ${res.status} ${await res.text()}`)
      const json = await res.json()
      files.push(...json.files)
      pageToken = json.nextPageToken
    } while (pageToken)
    return files
  }

  return { headers, list }
}

// Every folder under the root with the images directly inside it.
export async function listFolders(list, rootId) {
  const folders = await list(`'${rootId}' in parents and mimeType='${FOLDER}'`)
  // Stop here rather than publish an empty site because someone unshared the folder.
  if (!folders.length) throw new Error('Root folder is empty or not shared with the service account.')
  return Promise.all(
    folders.map(async (f) => ({ ...f, files: await list(`'${f.id}' in parents and mimeType contains 'image/'`) })),
  )
}

// Changes when a photo or folder is added, removed, replaced, moved or renamed; ignores listing order.
export function fingerprint(folders) {
  const lines = folders.flatMap((f) => [
    JSON.stringify([f.id, f.name]),
    ...f.files.map((p) => JSON.stringify([f.id, p.id, p.md5Checksum, p.name])),
  ])
  return createHash('sha1').update(lines.sort().join('\n')).digest('hex')
}
