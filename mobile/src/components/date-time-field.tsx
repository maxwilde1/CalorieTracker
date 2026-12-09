// A date-and-time picker for the PHONE (iPhone / Android).
// It wraps the native picker. On the website, date-time-field.web.tsx is used
// instead: Expo picks the ".web.tsx" version automatically on the web.

import DateTimePicker from '@react-native-community/datetimepicker';

type Props = {
  value: Date;
  onChange: (date: Date) => void;
  maxDate?: Date;   // the latest date that can be chosen
};

export function DateTimeField({ value, onChange, maxDate }: Props) {
  return (
    <DateTimePicker
      value={value}
      mode="datetime"
      display="compact"
      locale="en-GB"
      maximumDate={maxDate}
      onChange={(_event, date) => {
        // date is undefined if the user cancels
        if (date) onChange(date);
      }}
    />
  );
}
