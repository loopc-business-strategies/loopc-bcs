const express = require('express')
const { protect } = require('../middleware/auth')
const { bus } = require('../utils/realtimeBus')
const { resolveRequestTenantKey } = require('../config/tenants')

const router = express.Router()

router.get('/events', protect, (req, res) => {
  const tenantKey = resolveRequestTenantKey(req)
    .trim()
    .toLowerCase() || 'default'

  res.setHeader('Content-Type', 'text/event-stream')
  res.setHeader('Cache-Control', 'no-cache, no-transform')
  // Do not set Connection: keep-alive — forbidden on HTTP/2 and causes ERR_HTTP2_PROTOCOL_ERROR
  res.setHeader('X-Accel-Buffering', 'no')
  if (typeof res.flushHeaders === 'function') res.flushHeaders()

  res.write(`event: connected\n`)
  res.write(`data: ${JSON.stringify({ ok: true, tenant: tenantKey, time: new Date().toISOString() })}\n\n`)

  const onEvent = (event) => {
    if (String(event.tenant || 'default').trim().toLowerCase() !== tenantKey) return
    res.write(`event: ${event.type}\n`)
    res.write(`data: ${JSON.stringify(event.data || {})}\n\n`)
  }

  bus.on('event', onEvent)

  const heartbeat = setInterval(() => {
    res.write(`: keep-alive ${Date.now()}\n\n`)
  }, 25000)

  const cleanup = () => {
    clearInterval(heartbeat)
    bus.off('event', onEvent)
    try {
      res.end()
    } catch {
      /* ignore */
    }
  }

  req.on('close', cleanup)
  res.on('error', cleanup)
})

module.exports = router
