import { REPORT_ID } from './columns';
import type { Persona } from './personas';

export interface ScheduleInput {
  reportId: string;
  time: string;
  frequency: 'daily' | 'weekly' | 'monthly';
  format: 'csv' | 'xlsx';
  recipients: string[];
  filters?: Record<string, string>;
}

/** Builder for valid schedules; tests override only the field they are about. */
export const aSchedule = (owner: Persona, overrides: Partial<ScheduleInput> = {}): ScheduleInput => ({
  reportId: REPORT_ID,
  time: '10:30',
  frequency: 'weekly',
  format: 'xlsx',
  recipients: [owner.email],
  ...overrides,
});

/** Boundary-value table for the send-time rule: 07:00–22:00, minutes in 15-minute steps, HH:MM. */
export const TIME_CASES = {
  valid: ['07:00', '07:15', '14:45', '21:45', '22:00'],
  invalid: [
    { value: '06:45', reason: 'one step before the window', message: 'between 07:00 and 22:00' },
    { value: '22:15', reason: 'one step after the window', message: 'between 07:00 and 22:00' },
    { value: '14:20', reason: 'not a 15-minute step', message: ':00, :15, :30 or :45' },
    { value: '8:00', reason: 'missing leading zero', message: 'HH:MM' },
    { value: '24:00', reason: 'not a valid hour', message: 'HH:MM' },
    { value: 'noon', reason: 'free text', message: 'HH:MM' },
    { value: '', reason: 'empty', message: 'HH:MM' },
  ],
} as const;
