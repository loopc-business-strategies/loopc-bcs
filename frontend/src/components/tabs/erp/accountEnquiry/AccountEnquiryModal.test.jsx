import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import AccountEnquiryModal from './AccountEnquiryModal'

function renderModal(onClose = vi.fn()) {
  const result = render(
    <AccountEnquiryModal
      open
      onClose={onClose}
      enquiryBackdropColor="rgba(15, 23, 42, 0.45)"
      enquiryModalOffset={{ x: 0, y: 0 }}
      enquiryModalSize={{ width: 900, height: 640 }}
      enquiryModalDrag={{ active: false }}
      enquiryModalResizing={false}
      beginEnquiryModalDrag={() => {}}
      beginEnquiryModalResize={() => {}}
      enquiryLoading={false}
      accountEnquiryCode="1000"
      setAccountEnquiryCode={() => {}}
      setShowEnquiryLookupMenu={() => {}}
      showEnquiryLookupMenu={false}
      filteredGroupedSummaryAccounts={[]}
      setEnquiryStatus={() => {}}
      fetchAccountEnquiryByCode={() => {}}
      enquiryStatus={{ type: '', message: '' }}
      accountEnquiryData={null}
      buildAccountEnquiryHref={() => '#'}
    />,
  )
  return { ...result, onClose }
}

describe('AccountEnquiryModal close behavior', () => {
  it('stays open when the backdrop is clicked', () => {
    const { container, onClose } = renderModal()
    fireEvent.click(container.firstChild)
    expect(onClose).not.toHaveBeenCalled()
    expect(screen.getByText('Account Details — Statement of Account')).toBeTruthy()
  })

  it('closes from the top-right close button', () => {
    const { onClose } = renderModal()
    fireEvent.click(screen.getByRole('button', { name: 'Close account summary' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
