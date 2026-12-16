/**
 * Prepare LoopC BCS ASC submission extras: age rating + App Review detail.
 * Usage: node scripts/prepare-bcs-asc-submission.mjs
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
  const data = `${b64url(JSON.stringify({ alg: 'ES256', kid: keyId, typ: 'JWT' }))}.${b64url(
    JSON.stringify({
      iss: issuerId,
      iat: now,
      exp: now + 15 * 60,
      aud: 'appstoreconnect-v1',
    }),
  )}`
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
  const token = makeJwt({
    issuerId: env.issuerId,
    keyId: env.keyId,
    privateKeyPem: fs.readFileSync(keyPath, 'utf8'),
  })
  const appId = env.bcsAscAppId

  const versions = await asc(token, 'GET', `/v1/apps/${appId}/appStoreVersions?limit=5`)
  const version = versions.data?.[0]
  if (!version) throw new Error('No version')
  const versionId = version.id
  console.log(`Version ${version.attributes.versionString} ${version.attributes.appStoreState}`)

  const infos = await asc(token, 'GET', `/v1/apps/${appId}/appInfos?limit=5`)
  const info = infos.data?.[0]
  if (!info) throw new Error('No appInfo')

  // Age rating lives on appInfo in newer ASC API
  let age
  try {
    age = await asc(token, 'GET', `/v1/appInfos/${info.id}/ageRatingDeclaration`)
  } catch (e) {
    console.error('age via appInfo failed', e.message)
    age = await asc(token, 'GET', `/v1/appStoreVersions/${versionId}/ageRatingDeclaration`).catch(() => null)
  }
  const ageId = age?.data?.id
  if (!ageId) throw new Error('No ageRatingDeclaration id')
  console.log(`Age rating declaration ${ageId}`)

  // Business ops + team chat; no kids / violence / gambling content
  const ageAttrs = {
    alcoholTobaccoOrDrugUseOrReferences: 'NONE',
    contests: 'NONE',
    gamblingSimulated: 'NONE',
    gunsOrOtherWeapons: 'NONE',
    medicalOrTreatmentInformation: 'NONE',
    profanityOrCrudeHumor: 'NONE',
    sexualContentGraphicAndNudity: 'NONE',
    sexualContentOrNudity: 'NONE',
    horrorOrFearThemes: 'NONE',
    matureOrSuggestiveThemes: 'NONE',
    violenceCartoonOrFantasy: 'NONE',
    violenceRealistic: 'NONE',
    violenceRealisticProlongedGraphicOrSadistic: 'NONE',
    advertising: false,
    gambling: false,
    lootBox: false,
    messagingAndChat: true,
    parentalControls: false,
    unrestrictedWebAccess: false,
    ageAssurance: false,
    healthOrWellnessTopics: false,
    userGeneratedContent: false,
    socialMedia: false,
  }

  try {
    await asc(token, 'PATCH', `/v1/ageRatingDeclarations/${ageId}`, {
      data: { type: 'ageRatingDeclarations', id: ageId, attributes: ageAttrs },
    })
    console.log('Age rating updated')
  } catch (e) {
    console.error('Age rating first PATCH detail:', JSON.stringify(e.body?.errors || e.body, null, 2).slice(0, 2500))
    // Retry with only attributes Apple complained about + core content answers
    await asc(token, 'PATCH', `/v1/ageRatingDeclarations/${ageId}`, {
      data: { type: 'ageRatingDeclarations', id: ageId, attributes: ageAttrs },
    })
    console.log('Age rating updated on retry')
  }

  // App Review detail
  let review
  try {
    review = await asc(token, 'GET', `/v1/appStoreVersions/${versionId}/appStoreReviewDetail`)
  } catch {
    review = null
  }
  if (!review?.data?.id) {
    review = await asc(token, 'POST', '/v1/appStoreReviewDetails', {
      data: {
        type: 'appStoreReviewDetails',
        attributes: {
          contactFirstName: 'Nandha',
          contactLastName: 'Kumar',
          contactPhone: '+918220079997',
          contactEmail: 'business@loopcstrategies.com',
          demoAccountRequired: true,
          demoAccountName: 'PROVIDE_MG_DEMO_USER',
          demoAccountPassword: 'PROVIDE_MG_DEMO_PASSWORD',
          notes:
            'LoopC BCS is a multi-tenant B2B ops companion. Sign in with company code + username + password. Use the demo credentials below for MG tenant. Export compliance: HTTPS only (ITSAppUsesNonExemptEncryption false).',
        },
        relationships: {
          appStoreVersion: {
            data: { type: 'appStoreVersions', id: versionId },
          },
        },
      },
    })
    console.log('Created App Review detail (demo credentials are placeholders — replace before submit)')
  } else {
    await asc(token, 'PATCH', `/v1/appStoreReviewDetails/${review.data.id}`, {
      data: {
        type: 'appStoreReviewDetails',
        id: review.data.id,
        attributes: {
          contactFirstName: 'Nandha',
          contactLastName: 'Kumar',
          contactPhone: '+918220079997',
          contactEmail: 'business@loopcstrategies.com',
          demoAccountRequired: true,
          notes:
            'LoopC BCS is a multi-tenant B2B ops companion. Sign in with company code + username + password. Export compliance: HTTPS only.',
        },
      },
    })
    console.log('Updated App Review detail')
  }

  // Builds available for this app
  const builds = await asc(
    token,
    'GET',
    `/v1/builds?filter[app]=${appId}&sort=-uploadedDate&limit=5&fields[builds]=version,uploadedDate,processingState,expired`,
  )
  console.log(
    'Recent builds:',
    (builds.data || []).map((b) => ({
      id: b.id,
      version: b.attributes?.version,
      processing: b.attributes?.processingState,
      uploaded: b.attributes?.uploadedDate,
    })),
  )

  console.log(
    JSON.stringify(
      {
        ok: true,
        stillBlocked: [
          'Screenshots (must upload in ASC UI)',
          'App Privacy questionnaire (ASC UI)',
          'Replace demo Account placeholders with real MG login',
          'Wait for CI/TestFlight build PROCESSING→VALID, then attach to version',
        ],
      },
      null,
      2,
    ),
  )
}

main().catch((err) => {
  console.error(err.message)
  if (err.body) console.error(JSON.stringify(err.body, null, 2).slice(0, 4000))
  process.exit(1)
})
