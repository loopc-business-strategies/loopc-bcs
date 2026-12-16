/**
 * Fill App Store Connect listing metadata for LoopC BCS (en-US).
 * Usage: node scripts/fill-bcs-asc-listing.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const ascEnvPath = path.join(root, 'credentials', 'apple', 'asc.env')
const keyPath = path.join(root, 'credentials', 'apple', 'AuthKey_744D6GFXZ9.p8')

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

const DESCRIPTION = `LoopC BCS (Business Control System) is the mobile companion for the LoopC BCS web portal. Authorized users sign in with company code, username, and password to access tenant-specific operations data on the go.

Features
• Multi-tenant login (MG, CG, LoopC and related entities)
• ERP dashboard and financial reports
• Transaction visibility
• Team chat and notifications
• Live metal spot rates on Home

Requirements
• Active LoopC BCS account issued by your organization
• Internet connection to the LoopC BCS API

Support: contact your LoopC BCS administrator or LoopC Business Strategies.`

async function main() {
  const env = readAscEnv()
  const appId = env.bcsAscAppId
  if (!appId) throw new Error('bcsAscAppId missing in asc.env')
  const privateKeyPem = fs.readFileSync(keyPath, 'utf8')
  const token = makeJwt({
    issuerId: env.issuerId,
    keyId: env.keyId,
    privateKeyPem,
  })

  const versions = await asc(token, 'GET', `/v1/apps/${appId}/appStoreVersions?limit=5`)
  const version = versions?.data?.[0]
  if (!version) throw new Error('No app store version')
  const versionId = version.id
  console.log(`Version ${version.attributes.versionString} ${version.attributes.appStoreState} (${versionId})`)

  const locs = await asc(token, 'GET', `/v1/appStoreVersions/${versionId}/appStoreVersionLocalizations`)
  const en = (locs.data || []).find((l) => l.attributes.locale === 'en-US') || locs.data?.[0]
  if (!en) throw new Error('No version localization')

  await asc(token, 'PATCH', `/v1/appStoreVersionLocalizations/${en.id}`, {
    data: {
      type: 'appStoreVersionLocalizations',
      id: en.id,
      attributes: {
        description: DESCRIPTION,
        keywords: 'business,erp,ops,metal,trading,dashboard,reports,chat',
        supportUrl: 'https://loopcstrategies.com',
        marketingUrl: 'https://loopcstrategies.com',
      },
    },
  })
  console.log('Updated version localization')

  const infos = await asc(token, 'GET', `/v1/apps/${appId}/appInfos?limit=5`)
  const info = infos.data?.[0]
  if (!info) throw new Error('No app info')
  const infoLocs = await asc(token, 'GET', `/v1/appInfos/${info.id}/appInfoLocalizations`)
  const infoEn = (infoLocs.data || []).find((l) => l.attributes.locale === 'en-US') || infoLocs.data?.[0]

  await asc(token, 'PATCH', `/v1/appInfoLocalizations/${infoEn.id}`, {
    data: {
      type: 'appInfoLocalizations',
      id: infoEn.id,
      attributes: {
        name: 'LoopC BCS',
        subtitle: 'Business Control System',
        privacyPolicyUrl: 'https://loopcstrategies.com',
      },
    },
  })
  console.log('Updated app info localization')

  const cats = await asc(token, 'GET', '/v1/appCategories?filter[platforms]=IOS&limit=200')
  const business = (cats.data || []).find((c) => c.id === 'BUSINESS' || c.attributes?.name === 'Business')
  if (business) {
    await asc(token, 'PATCH', `/v1/appInfos/${info.id}`, {
      data: {
        type: 'appInfos',
        id: info.id,
        relationships: {
          primaryCategory: {
            data: { type: 'appCategories', id: business.id },
          },
        },
      },
    })
    console.log('Set primary category Business')
  }

  await asc(token, 'PATCH', `/v1/appStoreVersions/${versionId}`, {
    data: {
      type: 'appStoreVersions',
      id: versionId,
      attributes: {
        copyright: '2026 LoopC Business Strategies Private Limited',
      },
    },
  })
  console.log('Set copyright')

  console.log(
    JSON.stringify(
      {
        ok: true,
        stillRequired: [
          'iPhone screenshots (6.7" and/or 6.5")',
          'Age rating questionnaire',
          'App Privacy (nutrition labels)',
          'Build attached after CI/TestFlight processing',
          'App Review contact + demo login if needed',
          'Submit for Review → Apple approval (hours–days)',
        ],
      },
      null,
      2,
    ),
  )
}

main().catch((err) => {
  console.error(err.message)
  if (err.body) console.error(JSON.stringify(err.body, null, 2).slice(0, 3000))
  process.exit(1)
})
