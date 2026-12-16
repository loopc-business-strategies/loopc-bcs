/**
 * Create App Store provisioning profile "LoopC" for com.loopc.bcs via ASC API.
 *
 * Usage: node scripts/create-bcs-ios-profile.mjs
 * Writes: credentials/apple/ios/LoopC.mobileprovision
 */
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const ascEnvPath = path.join(root, 'credentials', 'apple', 'asc.env')
const keyPath = path.join(root, 'credentials', 'apple', 'AuthKey_744D6GFXZ9.p8')
const outDir = path.join(root, 'credentials', 'apple', 'ios')
const outPath = path.join(outDir, 'LoopC.mobileprovision')

const BUNDLE_ID = 'com.loopc.bcs'
const PROFILE_NAME = 'LoopC'
const PROFILE_TYPE = 'IOS_APP_STORE'
/** Capabilities required by mobile/ios entitlements (push + universal links). */
const REQUIRED_CAPABILITIES = ['PUSH_NOTIFICATIONS', 'ASSOCIATED_DOMAINS']
/** Prefer the distribution cert already embedded in CI (BUILD_CERTIFICATE_BASE64). */
const PREFERRED_CERT_SERIAL = process.env.IOS_DIST_CERT_SERIAL || 'SG9FXX2ZC3'

function readAscEnv() {
  const raw = fs.readFileSync(ascEnvPath, 'utf8')
  const out = {}
  for (const line of raw.split(/\r?\n/)) {
    const m = line.match(/^([^=]+)=(.*)$/)
    if (m) out[m[1].trim()] = m[2].trim()
  }
  return out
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
  offset++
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
  const ieee = derToJose(signer.sign(privateKeyPem))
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

async function main() {
  const env = readAscEnv()
  const privateKeyPem = fs.readFileSync(keyPath, 'utf8')
  const token = makeJwt({
    issuerId: env.issuerId,
    keyId: env.keyId,
    privateKeyPem,
  })

  const forceRecreate = process.argv.includes('--recreate')

  const bundles = await asc(
    token,
    'GET',
    `/v1/bundleIds?filter[identifier]=${encodeURIComponent(BUNDLE_ID)}&limit=5`,
  )
  const bundle = bundles?.data?.[0]
  if (!bundle) throw new Error(`Bundle ID ${BUNDLE_ID} not found`)
  console.log(`Bundle ID ${BUNDLE_ID} → ${bundle.id}`)

  const caps = await asc(token, 'GET', `/v1/bundleIds/${bundle.id}/bundleIdCapabilities`)
  const enabled = new Set(
    (caps?.data || []).map((c) => String(c.attributes?.capabilityType || '')),
  )
  for (const capabilityType of REQUIRED_CAPABILITIES) {
    if (enabled.has(capabilityType)) {
      console.log(`Capability already enabled: ${capabilityType}`)
      continue
    }
    console.log(`Enabling capability ${capabilityType}…`)
    await asc(token, 'POST', '/v1/bundleIdCapabilities', {
      data: {
        type: 'bundleIdCapabilities',
        attributes: { capabilityType },
        relationships: {
          bundleId: { data: { type: 'bundleIds', id: bundle.id } },
        },
      },
    })
    console.log(`Enabled ${capabilityType}`)
  }

  const existing = await asc(
    token,
    'GET',
    `/v1/profiles?filter[name]=${encodeURIComponent(PROFILE_NAME)}&filter[profileType]=${PROFILE_TYPE}&limit=10`,
  )
  let profile = (existing?.data || []).find((p) => p.attributes?.name === PROFILE_NAME)

  if (profile && forceRecreate) {
    console.log(`Deleting existing profile ${PROFILE_NAME} (${profile.id}) for recreate…`)
    await asc(token, 'DELETE', `/v1/profiles/${profile.id}`)
    profile = null
  }

  if (profile) {
    console.log(
      `Profile already exists: ${PROFILE_NAME} (${profile.id}) state=${profile.attributes?.profileState} (pass --recreate after capability changes)`,
    )
  } else {
    const listAll = await asc(token, 'GET', '/v1/certificates?limit=200')
    const distribution = (listAll?.data || []).filter((c) => {
      const t = String(c.attributes?.certificateType || '')
      return t === 'DISTRIBUTION' || t === 'IOS_DISTRIBUTION' || t.includes('DISTRIBUTION')
    })
    if (!distribution.length) {
      console.error(
        'No DISTRIBUTION certificates found. Types:',
        (listAll?.data || []).map((c) => c.attributes?.certificateType).join(', '),
      )
      throw new Error('Need an Apple Distribution certificate in the developer account')
    }

    let cert =
      distribution.find((c) => String(c.attributes?.serialNumber || '') === PREFERRED_CERT_SERIAL) ||
      distribution.find((c) => String(c.id || '') === PREFERRED_CERT_SERIAL) ||
      null
    if (!cert) {
      distribution.sort((a, b) =>
        String(b.attributes?.expirationDate || '').localeCompare(String(a.attributes?.expirationDate || '')),
      )
      cert = distribution[0]
      console.warn(
        `Preferred cert ${PREFERRED_CERT_SERIAL} not found; falling back to ${cert.id} serial=${cert.attributes?.serialNumber}`,
      )
    }
    console.log(
      `Using cert ${cert.id} type=${cert.attributes?.certificateType} serial=${cert.attributes?.serialNumber || '(none)'} name=${cert.attributes?.name || '(none)'} expires=${cert.attributes?.expirationDate}`,
    )

    console.log(`Creating profile "${PROFILE_NAME}"…`)
    const created = await asc(token, 'POST', '/v1/profiles', {
      data: {
        type: 'profiles',
        attributes: {
          name: PROFILE_NAME,
          profileType: PROFILE_TYPE,
        },
        relationships: {
          bundleId: {
            data: { type: 'bundleIds', id: bundle.id },
          },
          certificates: {
            data: [{ type: 'certificates', id: cert.id }],
          },
        },
      },
    })
    profile = created.data
    console.log(`Created profile ${PROFILE_NAME} (${profile.id})`)
  }

  // Re-fetch to get profileContent
  const full = await asc(token, 'GET', `/v1/profiles/${profile.id}`)
  const contentB64 = full?.data?.attributes?.profileContent
  if (!contentB64) throw new Error('Profile has no profileContent')

  fs.mkdirSync(outDir, { recursive: true })
  fs.writeFileSync(outPath, Buffer.from(contentB64, 'base64'))
  console.log(`Wrote ${outPath}`)

  // Print base64 length for GitHub secret (do not dump full secret to console by default)
  const secretB64 = Buffer.from(contentB64, 'base64').toString('base64')
  console.log(
    JSON.stringify(
      {
        ok: true,
        profileName: PROFILE_NAME,
        profileId: profile.id,
        bundleId: BUNDLE_ID,
        path: outPath,
        base64Bytes: Buffer.byteLength(secretB64),
        githubSecret: 'BUILD_PROVISION_PROFILE_BASE64',
        next: `gh secret set BUILD_PROVISION_PROFILE_BASE64 < ${path.relative(root, outPath).replace(/\\/g, '/')}  (or PowerShell base64 of the file)`,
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
