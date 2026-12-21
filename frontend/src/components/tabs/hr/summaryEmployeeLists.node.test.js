import { describe, expect, test } from 'vitest'
import {
  filterSummaryEmployees,
  getWorkingTodayEmployees,
  hasPayrollRebate,
  partitionRebateEmployees,
} from './summaryEmployeeLists'

describe('summaryEmployeeLists helpers', () => {
  test('Working Today: 34 present employees produce exact count and list, excluding absent/leave/archived/duplicates', () => {
    const presentRows = Array.from({ length: 34 }, (_, i) => ({
      id: `emp-${i + 1}`,
      employeeId: `emp-${i + 1}`,
      employeeCode: `EMP-${String(i + 1).padStart(3, '0')}`,
      name: `Worker ${i + 1}`,
      department: i % 2 === 0 ? 'Production' : 'HR',
      phoneNumber: `+9989000000${String(i).padStart(2, '0')}`,
      joiningDate: '2026-05-01',
      status: 'present',
    }))
    const rows = [
      ...presentRows,
      { ...presentRows[0] }, // duplicate
      { id: 'emp-901', employeeId: 'emp-901', employeeCode: 'EMP-901', name: 'Absent', department: 'HR', status: 'absent' },
      { id: 'emp-902', employeeId: 'emp-902', employeeCode: 'EMP-902', name: 'Leave', department: 'HR', status: 'leave' },
      { id: 'emp-903', employeeId: 'emp-903', employeeCode: 'EMP-903', name: 'Archived', department: 'HR', status: 'present', isDeleted: true },
    ]
    const employeeById = new Map([
      ['emp-1', { _id: 'emp-1', salaryAgreed: 5650000, salaryCardNumber: '226180001' }],
    ])

    const list = getWorkingTodayEmployees(rows, employeeById)
    expect(list).toHaveLength(34)
    expect(list[0]).toMatchObject({
      employeeCode: 'EMP-001',
      salaryAgreed: 5650000,
      salaryCardNumber: '226180001',
      attendanceStatus: 'present',
    })
  })

  test('With Rebate & Without Rebate: 34 with rebate + 32 without rebate match exact counts without duplicates', () => {
    const withRebateRows = Array.from({ length: 34 }, (_, i) => ({
      id: `wr-${i + 1}`,
      name: `Rebate Emp ${i + 1}`,
      employeeCode: `EMP-R${i + 1}`,
      department: 'Production',
      salaryAgreed: 11200000,
      rebate: 5000000,
      rebateCollected: i % 2 === 0,
      emp: { _id: `wr-${i + 1}`, joiningDate: '2026-05-01' },
    }))
    const withoutRebateRows = Array.from({ length: 32 }, (_, i) => ({
      id: `nr-${i + 1}`,
      name: `No Rebate Emp ${i + 1}`,
      employeeCode: `EMP-N${i + 1}`,
      department: 'HR',
      salaryAgreed: 4472000,
      rebate: i % 2 === 0 ? 0 : null,
      rebateCollected: false,
      emp: { _id: `nr-${i + 1}`, joiningDate: '2026-05-01' },
    }))

    const allRows = [
      ...withRebateRows,
      { ...withRebateRows[0] }, // duplicate must not double-count
      ...withoutRebateRows,
      { id: 'up-1', name: 'Upcoming', upcoming: true, rebate: 1000000, emp: { _id: 'up-1' } },
    ]

    const { withRebate, withoutRebate } = partitionRebateEmployees(allRows)
    expect(withRebate).toHaveLength(34)
    expect(withoutRebate).toHaveLength(32)
    expect(withRebate.every((e) => hasPayrollRebate(e))).toBe(true)
    expect(withoutRebate.every((e) => !hasPayrollRebate(e))).toBe(true)
  })

  test('filterSummaryEmployees searches by name or employee ID and filters by department and status', () => {
    const list = [
      { id: '1', employeeId: '1', employeeCode: 'EMP-010', name: 'Aziz Karimov', department: 'Production', status: 'collected' },
      { id: '2', employeeId: '2', employeeCode: 'EMP-011', name: 'Dilshod Umarov', department: 'Logistics', status: 'pending' },
      { id: '3', employeeId: '3', employeeCode: 'EMP-012', name: 'Malika Saidova', department: 'Production', status: 'pending' },
    ]

    expect(filterSummaryEmployees(list, { search: 'EMP-011' }).map((e) => e.employeeCode)).toEqual(['EMP-011'])
    expect(filterSummaryEmployees(list, { search: 'aziz' }).map((e) => e.employeeCode)).toEqual(['EMP-010'])
    expect(filterSummaryEmployees(list, { department: 'Production' }).map((e) => e.employeeCode)).toEqual(['EMP-010', 'EMP-012'])
    expect(filterSummaryEmployees(list, { status: 'pending' }).map((e) => e.employeeCode)).toEqual(['EMP-011', 'EMP-012'])
    expect(filterSummaryEmployees(list, { department: 'Production', status: 'pending' }).map((e) => e.employeeCode)).toEqual(['EMP-012'])
  })
})
