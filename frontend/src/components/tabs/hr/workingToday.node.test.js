import { describe, expect, test } from 'vitest'
import { filterWorkingTodayEmployees, getWorkingTodayEmployees } from './workingToday'

describe('workingToday helpers', () => {
  test('counts 34 present employees and returns the exact same 34 employees', () => {
    const rows = Array.from({ length: 34 }, (_, i) => ({
      id: `emp-${i + 1}`,
      employeeId: `emp-${i + 1}`,
      employeeCode: `EMP-${String(i + 1).padStart(3, '0')}`,
      name: `Worker ${i + 1}`,
      department: i % 2 === 0 ? 'Production' : 'HR',
      phoneNumber: `+9989000000${String(i).padStart(2, '0')}`,
      joiningDate: '2026-05-01',
      status: 'present',
    }))

    const list = getWorkingTodayEmployees(rows)
    expect(list).toHaveLength(34)
    expect(list.map((e) => e.employeeCode)).toEqual(rows.map((r) => r.employeeCode))
  })

  test('excludes absent, leave, sick, archived, and duplicate employee rows', () => {
    const rows = [
      { id: '1', employeeId: '1', employeeCode: 'EMP-001', name: 'Alice', department: 'HR', status: 'present' },
      { id: '1', employeeId: '1', employeeCode: 'EMP-001', name: 'Alice', department: 'HR', status: 'present' },
      { id: '2', employeeId: '2', employeeCode: 'EMP-002', name: 'Bob', department: 'HR', status: 'late' },
      { id: '3', employeeId: '3', employeeCode: 'EMP-003', name: 'Cara', department: 'Sales', status: 'wfh' },
      { id: '4', employeeId: '4', employeeCode: 'EMP-004', name: 'Dan', department: 'Sales', status: 'absent' },
      { id: '5', employeeId: '5', employeeCode: 'EMP-005', name: 'Eve', department: 'Sales', status: 'leave' },
      { id: '6', employeeId: '6', employeeCode: 'EMP-006', name: 'Frank', department: 'HR', status: 'sick' },
      { id: '7', employeeId: '7', employeeCode: 'EMP-007', name: 'Grace', department: 'HR', status: 'present', isDeleted: true },
    ]

    const list = getWorkingTodayEmployees(rows)
    expect(list.map((e) => e.employeeCode)).toEqual(['EMP-001', 'EMP-002', 'EMP-003'])
  })

  test('filters by search (name or employee ID), department, and attendance status', () => {
    const list = getWorkingTodayEmployees([
      { id: '1', employeeId: '1', employeeCode: 'EMP-010', name: 'Aziz Karimov', department: 'Production', status: 'present' },
      { id: '2', employeeId: '2', employeeCode: 'EMP-011', name: 'Dilshod Umarov', department: 'Logistics', status: 'late' },
      { id: '3', employeeId: '3', employeeCode: 'EMP-012', name: 'Malika Saidova', department: 'Production', status: 'wfh' },
    ])

    expect(filterWorkingTodayEmployees(list, { search: 'EMP-011' }).map((e) => e.employeeCode)).toEqual(['EMP-011'])
    expect(filterWorkingTodayEmployees(list, { search: 'aziz' }).map((e) => e.employeeCode)).toEqual(['EMP-010'])
    expect(filterWorkingTodayEmployees(list, { department: 'Production' }).map((e) => e.employeeCode)).toEqual(['EMP-010', 'EMP-012'])
    expect(filterWorkingTodayEmployees(list, { status: 'late' }).map((e) => e.employeeCode)).toEqual(['EMP-011'])
    expect(filterWorkingTodayEmployees(list, { department: 'Production', status: 'wfh' }).map((e) => e.employeeCode)).toEqual(['EMP-012'])
  })
})
