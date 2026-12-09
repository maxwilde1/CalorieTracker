// The WEBSITE version of showAlert (see show-alert.ts).
// Expo picks this ".web.ts" file automatically in the browser.

import type { AlertButton } from 'react-native';

export function showAlert(
  title: string,
  message?: string,
  buttons?: AlertButton[]
) {
  const text = message ? `${title}\n\n${message}` : title;

  // Only one button (or none): just show the message
  if (!buttons || buttons.length <= 1) {
    window.alert(text);
    buttons?.[0]?.onPress?.();
    return;
  }

  // Two or more buttons: ask OK / Cancel. OK runs the first button that is
  // not the "cancel" one; Cancel runs the cancel button (if there is one).
  const confirmed = window.confirm(text);
  const cancelButton = buttons.find((button) => button.style === 'cancel');
  const actionButton = buttons.find((button) => button.style !== 'cancel');

  if (confirmed) {
    actionButton?.onPress?.();
  } else {
    cancelButton?.onPress?.();
  }
}
