// Small helper functions shared by the tabs.
// (They used to sit at the top of the big index.tsx file.)

// --------------------------------------------------
// DATE HELPERS (used by the diary's date navigation)
// --------------------------------------------------

// True when two Dates fall on the same calendar day (local time).
// We compare year, month and day separately so the time of day is ignored.
export function isSameDay(a: Date, b: Date) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

// Turns a Date into a friendly label: "Today", "Yesterday" or e.g. "Tue 1 Dec".
export function formatDayLabel(date: Date) {
  const today = new Date();

  // Build "yesterday" by moving today back by one day
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);

  if (isSameDay(date, today)) return 'Today';
  if (isSameDay(date, yesterday)) return 'Yesterday';

  // Only show the year when the date is not in the current year
  return date.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    ...(date.getFullYear() !== today.getFullYear() && { year: 'numeric' }),
  });
}

// Midnight at the start of a day (local time). Returns a NEW Date;
// the one you pass in is not changed.
export function startOfDay(date: Date) {
  const start = new Date(date);
  start.setHours(0, 0, 0, 0);
  return start;
}

// A text key for a day, e.g. "2026-12-8". Used to group meals by day.
// (Local time, so a meal at 23:30 stays on its own day.)
export function dayKey(date: Date) {
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
}

// A date as "2026-12-09" (with leading zeros). This is the format the
// database uses for a plain date, e.g. the daily_activity table.
export function isoDay(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

// --------------------------------------------------
// GOAL HELPERS
// --------------------------------------------------

// Turns the text typed into a goal box into a number.
// Blank is allowed and means "no goal" (null).
// Returns { ok: false } when the text is not a sensible whole number.
export function parseGoal(text: string, max: number) {

  const cleaned = text.trim().replace(',', '.');

  if (cleaned === '') return { ok: true, value: null as number | null };

  const number = Number(cleaned);

  if (!Number.isFinite(number) || number <= 0 || number > max) {
    return { ok: false, value: null as number | null };
  }

  return { ok: true, value: Math.round(number) as number | null };
}

// Works out how far through a daily goal someone is.
// percent is for the width of the bar (never more than 100).
export function goalProgress(total: number, goal: number, unit: string) {

  const percent = Math.min(100, Math.max(0, (total / goal) * 100));
  const difference = Math.round(goal - total);

  return {
    percent,
    over: difference < 0,
    label:
      difference >= 0
        ? `${difference} ${unit} left of ${goal}`
        : `${-difference} ${unit} over ${goal}`,
  };
}

