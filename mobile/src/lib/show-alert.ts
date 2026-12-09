// A pop-up message that works on the phone AND on the website.
//
// React Native's built-in Alert.alert() does nothing in a web browser, so
// on the website the messages (and the "Are you sure?" questions for
// Delete and Log out) would silently never appear. The screens call
// showAlert() instead. On a phone it uses the normal pop-up; on the web,
// show-alert.web.ts uses the browser's own window.alert / window.confirm.

import { Alert, type AlertButton } from 'react-native';

export function showAlert(
  title: string,
  message?: string,
  buttons?: AlertButton[]
) {
  Alert.alert(title, message, buttons);
}
