// The WEBSITE version of the date-and-time picker.
// The native picker does not work in a browser, so this uses the browser's
// own <input type="datetime-local">, which has a built-in calendar and clock.

import { createElement } from 'react';

import { useThemeColors } from '@/components/app-text';

type Props = {
  value: Date;
  onChange: (date: Date) => void;
  maxDate?: Date;
};

// The browser wants text like "2026-12-09T14:30" in LOCAL time
function toInputValue(date: Date) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}`
  );
}

export function DateTimeField({ value, onChange, maxDate }: Props) {

  const colors = useThemeColors();

  return createElement('input', {
    type: 'datetime-local',
    value: toInputValue(value),
    max: maxDate ? toInputValue(maxDate) : undefined,
    onChange: (event: { target: { value: string } }) => {
      const date = new Date(event.target.value);
      // An empty or half-typed box gives an invalid date: ignore it
      if (!Number.isNaN(date.getTime())) onChange(date);
    },
    style: {
      padding: 6,
      fontSize: 14,
      color: colors.text,
      backgroundColor: 'transparent',
      border: '1px solid #888888',
      borderRadius: 6,
    },
  });
}
