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

/** Boundary-value table for the send-time rule: 09:00–21:00, minutes in 5-minute steps, HH:MM. */
export const TIME_CASES = {
  valid: ['09:00', '09:05', '14:35', '20:55', '21:00'],
  invalid: [
    { value: '08:55', reason: 'one step before the window', message: 'between 09:00 and 21:00' },
    { value: '21:05', reason: 'one step after the window', message: 'between 09:00 and 21:00' },
    { value: '14:32', reason: 'not a 5-minute step', message: '5-minute steps' },
    { value: '9:00', reason: 'missing leading zero', message: 'HH:MM' },
    { value: '24:00', reason: 'not a valid hour', message: 'HH:MM' },
    { value: 'noon', reason: 'free text', message: 'HH:MM' },
    { value: '', reason: 'empty', message: 'HH:MM' },
  ],
} as const;
