import { describe, expect, it } from 'vitest'
import { APP_NAME, getTenantBranding } from './branding'

describe('mobile branding', () => {
  it('uses LoopC BCS as the mobile app display name', () => {
    expect(APP_NAME).toBe('LoopC BCS')
    expect(getTenantBranding('mg').appName).toBe('LoopC BCS')
    expect(getTenantBranding('cg').appName).toBe('LoopC BCS')
    expect(getTenantBranding('loopc').appName).toBe('LoopC BCS')
  })

  it('returns tenant-specific branding by company code', () => {
    expect(getTenantBranding('mg').displayName).toBe('MG')
    expect(getTenantBranding('mg').colors.primary).toBe('#EA580C')

    expect(getTenantBranding('cg').displayName).toBe('CG')
    expect(getTenantBranding('cg').colors.primary).toBe('#16A34A')

    expect(getTenantBranding('loopc').displayName).toBe('LoopC')
    expect(getTenantBranding('loopc').colors.primary).toBe('#2563EB')
  })
})
