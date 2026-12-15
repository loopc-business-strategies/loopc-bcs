import React from 'react'
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import VoucherActivityLogModal from './VoucherActivityLogModal'

vi.mock('../../../context/AuthContext', () => ({
  useAuth: () => ({ token: 'test-token' }),
}))

vi.mock('../../../api/erp-accounting', () => ({
  default: {
    getActivityLogs: vi.fn(async () => ({ items: [], pagination: { page: 1, limit: 50, total: 0, pages: 1 } })),
  },
}))

describe('VoucherActivityLogModal close behavior', () => {
  it('does not close when the dimmed overlay is clicked', async () => {
    const onClose = vi.fn()
    render(
      <VoucherActivityLogModal
        open
        onClose={onClose}
        voucherType="payment"
        voucherLabel="Payment"
      />,
    )
    await waitFor(() => {
      expect(screen.getByText(/Payment — Activity Log/)).toBeTruthy()
    })
    fireEvent.click(screen.getByTestId('voucher-activity-log-backdrop'))
    expect(onClose).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
