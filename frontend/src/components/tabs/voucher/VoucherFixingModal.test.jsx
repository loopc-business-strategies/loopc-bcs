import React from 'react'
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import VoucherFixingModal from './VoucherFixingModal'

const voucher = {
  _id: 'fix-1',
  type: 'purchase',
  currency: 'USD',
  voucherMeta: {
    partyCode: 'P1',
    partyName: 'Party',
    fixingType: 'unfixed',
    lineItems: [{ pureWeight: 10, stockCode: 'XAU' }],
    fixings: [],
  },
}

describe('VoucherFixingModal close behavior', () => {
  it('does not close when the dimmed overlay is clicked', () => {
    const onClose = vi.fn()
    render(
      <VoucherFixingModal
        voucher={voucher}
        docNo="PUR/2026/0001"
        liveSnapshot={null}
        canManage
        onClose={onClose}
        onFix={() => {}}
        onRemove={() => {}}
      />,
    )
    fireEvent.mouseDown(screen.getByTestId('voucher-fixing-backdrop'))
    fireEvent.click(screen.getByTestId('voucher-fixing-backdrop'))
    expect(onClose).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
