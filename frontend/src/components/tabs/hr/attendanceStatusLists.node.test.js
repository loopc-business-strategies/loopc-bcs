import { describe, expect, test } from 'vitest'
import {
  filterAttendanceStatusEmployees,
  getAttendanceStatusEmployees,
} from './attendanceStatusLists'

const roster = [
  { _id: '1', employeeCode: 'EMP-001', name: 'Aziz Karimov', department: 'Production', phoneNumber: '+998901111111', joiningDate: '2026-05-01' },
  { _id: '2', employeeCode: 'EMP-002', name: 'Dilshod Umarov', department: 'Logistics', phoneNumber: '+998902222222', joiningDate: '2026-06-01' },
  { _id: '3', employeeCode: 'EMP-003', name: 'Malika Saidova', department: 'Production', phoneNumber: '+998903333333', joiningDate: '2026-07-01' },
  { _id: '4', employeeCode: 'EMP-004', name: 'Jasur Alimov', department: 'HR', phoneNumber: '+998904444444', joiningDate: '2026-08-01' },
  { _id: '5', employeeCode: 'EMP-005', name: 'Nigora Tursunova', department: 'HR', phoneNumber: '+998905555555', joiningDate: '2026-09-01' },
  { _id: '6', employeeCode: 'EMP-006', name: 'Sardor Rakhimov', department: 'Sales', phoneNumber: '+998906666666', joiningDate: '2026-10-01' },
  { _id: '7', employeeCode: 'EMP-007', name: 'Archived Emp', department: 'Sales', isDeleted: true },
]

describe('attendanceStatusLists', () => {
  test('Absent = 3 returns those exact 3 absent employees; Present and On Leave return their exact employees', () => {
    const rowsDec21 = {
      1: { status: 'present', checkIn: '09:00', checkOut: '18:00' },
      2: { status: 'absent', checkIn: '', checkOut: '' },
      3: { status: 'absent', checkIn: '', checkOut: '' },
      4: { status: 'absent', checkIn: '', checkOut: '' },
      5: { status: 'leave', checkIn: '', checkOut: '' },
      6: { status: 'present', checkIn: '08:55', checkOut: '17:55' },
      7: { status: 'absent', checkIn: '', checkOut: '' },
    }

    const absent = getAttendanceStatusEmployees([...roster, roster[1]], rowsDec21, 'absent')
    expect(absent).toHaveLength(3)
    expect(absent.map((e) => e.employeeCode)).toEqual(['EMP-002', 'EMP-003', 'EMP-004'])

    const present = getAttendanceStatusEmployees(roster, rowsDec21, 'present')
    expect(present).toHaveLength(2)
    expect(present.map((e) => e.employeeCode)).toEqual(['EMP-001', 'EMP-006'])
    expect(present[0]).toMatchObject({ checkIn: '09:00', checkOut: '18:00' })

    const onLeave = getAttendanceStatusEmployees(roster, rowsDec21, 'leave')
    expect(onLeave).toHaveLength(1)
    expect(onLeave[0].employeeCode).toBe('EMP-005')
  })

  test('changing attendance date rows updates absent count and list', () => {
    const rowsDec20 = {
      1: { status: 'absent', checkIn: '', checkOut: '' },
      2: { status: 'present', checkIn: '09:00', checkOut: '18:00' },
      3: { status: 'present', checkIn: '09:00', checkOut: '18:00' },
      4: { status: 'present', checkIn: '09:00', checkOut: '18:00' },
      5: { status: 'present', checkIn: '09:00', checkOut: '18:00' },
      6: { status: 'present', checkIn: '09:00', checkOut: '18:00' },
    }

    const absentDec20 = getAttendanceStatusEmployees(roster, rowsDec20, 'absent')
    expect(absentDec20).toHaveLength(1)
    expect(absentDec20[0].employeeCode).toBe('EMP-001')
  })

  test('filters by employee name, employee ID, and department', () => {
    const list = getAttendanceStatusEmployees(
      roster,
      {
        1: { status: 'present' },
        2: { status: 'absent' },
        3: { status: 'absent' },
        4: { status: 'absent' },
        5: { status: 'present' },
        6: { status: 'present' },
      },
      'absent',
    )

    expect(filterAttendanceStatusEmployees(list, { search: 'EMP-003' }).map((e) => e.employeeCode)).toEqual(['EMP-003'])
    expect(filterAttendanceStatusEmployees(list, { search: 'dilshod' }).map((e) => e.employeeCode)).toEqual(['EMP-002'])
    expect(filterAttendanceStatusEmployees(list, { department: 'HR' }).map((e) => e.employeeCode)).toEqual(['EMP-004'])
  })
})
