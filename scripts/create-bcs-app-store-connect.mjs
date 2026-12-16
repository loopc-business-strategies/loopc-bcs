/**
 * Ensure App Store Connect has LoopC BCS (com.loopc.bcs).
 *
 * Usage: node scripts/create-bcs-app-store-connect.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const ascEnvPath = path.join(root, 'credentials', 'apple', 'asc.env')
const keyPath = path.join(root, 'credentials', 'apple', 'AuthKey_744D6GFXZ9.p8')

const BUNDLE_ID = 'com.loopc.bcs'
const APP_NAME = 'LoopC BCS'
const SKU = 'loopc-bcs'
const PRIMARY_LOCALE = 'en-US'

function readAscEnv() {
  const raw = fs.readFileSync(ascEnvPath, 'utf8')
  const out = {}
  for (const line of raw.split(/\r?\n/)) {
    const m = line.match(/^([^=]+)=(.*)$/)
    if (m) out[m[1].trim()] = m[2].trim()
  }
  return out
}

function writeAscEnvKey(key, value) {
  let raw = fs.readFileSync(ascEnvPath, 'utf8')
  const re = new RegExp(`^${key}=.*$`, 'm')
  if (re.test(raw)) {
    raw = raw.replace(re, `${key}=${value}`)
  } else {
    raw = raw.trimEnd() + `\n${key}=${value}\n`
  }
  fs.writeFileSync(ascEnvPath, raw)
}

function b64url(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
}

function derToJose(der) {
  let offset = 0
  if (der[offset++] !== 0x30) throw new Error('Bad DER')
  offset++ // seq len
  if (der[offset++] !== 0x02) throw new Error('Bad DER r')
  let rLen = der[offset++]
  let r = der.subarray(offset, offset + rLen)
  offset += rLen
  if (der[offset++] !== 0x02) throw new Error('Bad DER s')
  let sLen = der[offset++]
  let s = der.subarray(offset, offset + sLen)
  while (r.length > 32 && r[0] === 0) r = r.subarray(1)
  while (s.length > 32 && s[0] === 0) s = s.subarray(1)
  const out = Buffer.alloc(64)
  r.copy(out, 32 - r.length)
  s.copy(out, 64 - s.length)
  return out
}

function makeJwt({ issuerId, keyId, privateKeyPem }) {
  const now = Math.floor(Date.now() / 1000)
  const header = { alg: 'ES256', kid: keyId, typ: 'JWT' }
  const payload = {
    iss: issuerId,
    iat: now,
    exp: now + 15 * 60,
    aud: 'appstoreconnect-v1',
  }
  const encHeader = b64url(JSON.stringify(header))
  const encPayload = b64url(JSON.stringify(payload))
  const data = `${encHeader}.${encPayload}`
  const signer = crypto.createSign('SHA256')
  signer.update(data)
  signer.end()
  const der = signer.sign(privateKeyPem)
  const ieee = derToJose(der)
  return `${data}.${ieee.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_')}`
}

async function asc(token, method, urlPath, body) {
  const res = await fetch(`https://api.appstoreconnect.apple.com${urlPath}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  const text = await res.text()
  let json = null
  try {
    json = JSON.parse(text)
  } catch {
    /* */
  }
  if (!res.ok) {
    const err = new Error(`ASC ${method} ${urlPath} → ${res.status}`)
    err.status = res.status
    err.body = json || text
    throw err
  }
  return json
}

async function ensureBundleId(token) {
  const listed = await asc(
    token,
    'GET',
    `/v1/bundleIds?filter[identifier]=${encodeURIComponent(BUNDLE_ID)}&limit=10`,
  )
  const existing = listed?.data?.[0]
  if (existing) {
    console.log(`Bundle ID already exists: ${BUNDLE_ID} (${existing.id})`)
    return existing
  }

  console.log(`Creating Bundle ID ${BUNDLE_ID}…`)
  const created = await asc(token, 'POST', '/v1/bundleIds', {
    data: {
      type: 'bundleIds',
      attributes: {
        identifier: BUNDLE_ID,
        name: APP_NAME,
        platform: 'IOS',
      },
    },
  })
  console.log(`Created Bundle ID ${BUNDLE_ID} (${created.data.id})`)
  return created.data
}

async function ensureApp(token, bundleIdResourceId) {
  const listed = await asc(
    token,
    'GET',
    `/v1/apps?filter[bundleId]=${encodeURIComponent(BUNDLE_ID)}&limit=10`,
  )
  const existing = listed?.data?.[0]
  if (existing) {
    console.log(
      `App already exists: ${existing.attributes?.name} (${existing.id}) bundle=${existing.attributes?.bundleId}`,
    )
    return existing
  }

  console.log(`Creating App Store Connect app "${APP_NAME}"…`)
  try {
    const created = await asc(token, 'POST', '/v1/apps', {
      data: {
        type: 'apps',
        attributes: {
          name: APP_NAME,
          primaryLocale: PRIMARY_LOCALE,
          sku: SKU,
          bundleId: BUNDLE_ID,
        },
      },
    })
    console.log(`Created app ${APP_NAME} (${created.data.id})`)
    return created.data
  } catch (err) {
    if (err.status === 403) {
      console.error(`
API key cannot CREATE apps (GET/UPDATE only).

Do this once in App Store Connect (web):
  1. https://appstoreconnect.apple.com/apps → blue (+) → New App
  2. Platforms: iOS
  3. Name: ${APP_NAME}
  4. Primary Language: English (U.S.)
  5. Bundle ID: ${BUNDLE_ID}  (already registered)
  6. SKU: ${SKU}
  7. Create

Then re-run: node scripts/create-bcs-app-store-connect.mjs
(it will detect the app and write bcsAscAppId to credentials/apple/asc.env)
`)
    }
    throw err
  }
}

async function main() {
  const env = readAscEnv()
  if (!env.issuerId || !env.keyId) throw new Error('asc.env missing issuerId/keyId')
  const privateKeyPem = fs.readFileSync(keyPath, 'utf8')
  const token = makeJwt({
    issuerId: env.issuerId,
    keyId: env.keyId,
    privateKeyPem,
  })

  const bundle = await ensureBundleId(token)
  const app = await ensureApp(token, bundle.id)

  writeAscEnvKey('bcsAscAppId', app.id)
  // Keep nexaAscAppId for legacy; also mirror for scripts that still read it during transition
  if (!env.bcsAscAppId) {
    console.log(`Wrote bcsAscAppId=${app.id} to credentials/apple/asc.env`)
  } else {
    console.log(`Updated bcsAscAppId=${app.id} in credentials/apple/asc.env`)
  }

  console.log(
    JSON.stringify(
      {
        ok: true,
        bundleId: BUNDLE_ID,
        appName: APP_NAME,
        ascAppId: app.id,
        sku: SKU,
      },
      null,
      2,
    ),
  )
}

main().catch((err) => {
  console.error(err.message)
  if (err.body) console.error(JSON.stringify(err.body, null, 2))
  process.exit(1)
})
