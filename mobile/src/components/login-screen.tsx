// LOGIN SCREEN: log in, plus the (currently hidden) forgot-password screens.
// This is the old logged-out half of index.tsx, moved into its own file.
// The root layout shows it whenever nobody is logged in.

import { useState } from 'react';
import { View, TextInput, Button } from 'react-native';

import { showAlert } from '@/lib/show-alert';

import { Text, useThemeColors } from '@/components/app-text';
import {
  loginUser,
  sendPasswordResetCode,
  resetPasswordWithCode,
} from '@/lib/supabase';

// --------------------------------------------------

// The "Forgot password?" button is hidden while this is false.
// The recovery code below is finished, but it only works once Supabase
// has a custom email sender (SMTP) set up, because the emailed code must
// be added to the Reset Password email template, and Supabase only allows
// editing templates with custom SMTP.
// To turn it on later: set up SMTP, put {{ .Token }} in the template, then
// change false to true.
const PASSWORD_RECOVERY_ENABLED: boolean = false;


// onLoggedIn is called after a successful login, so the layout can
// switch to the tabs straight away.
export default function LoginScreen({ onLoggedIn }: { onLoggedIn: () => void }) {

  // Colours for the current light or dark mode
  const colors = useThemeColors();

  // Stores the login details
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  // Forgot-password screens.
  // 'login' = normal login, 'request-code' = ask for an emailed code,
  // 'enter-code' = type the code and a new password.
  const [authMode, setAuthMode] =
    useState<'login' | 'request-code' | 'enter-code'>('login');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [resetBusy, setResetBusy] = useState(false);

  // --------------------------------------------------
  // LOGIN
  // --------------------------------------------------

  async function handleLogin() {

    // Prevents multiple login attempts
    if (loading) return;

    setLoading(true);

    try {

      // Sends email and password to Supabase
      const success = await loginUser(email.trim(), password);

      if (success) {

        onLoggedIn();
        setPassword('');

        showAlert('Success!', 'You are logged in!');

      } else {

        showAlert(
          'Login failed',
          'Check your email and password.'
        );
      }

    } catch {

      showAlert(
        'Error',
        'Something went wrong during login.'
      );

    } finally {

      setLoading(false);
    }
  }



  // --------------------------------------------------
  // NEW: FORGOT PASSWORD
  // --------------------------------------------------

  // Step 1: ask for a code to be emailed
  async function handleSendCode() {

    if (resetBusy) return;

    const trimmed = email.trim();

    if (trimmed === '') {
      showAlert('Email needed', 'Please enter your email address.');
      return;
    }

    setResetBusy(true);

    try {
      const sent = await sendPasswordResetCode(trimmed);

      if (sent) {
        setAuthMode('enter-code');
      } else {
        showAlert(
          'Could not send the code',
          'Check the email address, wait a minute, and try again.'
        );
      }

    } finally {
      setResetBusy(false);
    }
  }

  // Step 2: check the code and set the new password
  async function handleResetPassword() {

    if (resetBusy) return;

    if (resetCode.trim() === '') {
      showAlert('Code needed', 'Enter the code from the email.');
      return;
    }

    // Supabase's default minimum password length is 6
    if (newPassword.length < 6) {
      showAlert('Password too short', 'Use at least 6 characters.');
      return;
    }

    setResetBusy(true);

    try {
      const result = await resetPasswordWithCode(
        email.trim(),
        resetCode.trim(),
        newPassword
      );

      if (result === 'bad-code') {
        showAlert(
          'Code not accepted',
          'The code may be wrong or expired. You can ask for a new one.'
        );
        return;
      }

      // Either way we are now logged in (the code worked)
      onLoggedIn();
      setAuthMode('login');
      setResetCode('');
      setNewPassword('');
      setPassword('');

      if (result === 'ok') {
        showAlert('Password changed', 'You are now logged in.');
      } else {
        showAlert(
          'Logged in, but...',
          'The code worked, but your new password was not saved. Try again from the login screen.'
        );
      }

    } finally {
      setResetBusy(false);
    }
  }



  // NEW: the two forgot-password screens use the same style as login
  if (authMode !== 'login') {

    return (
      <View
        style={{
          flex: 1,
          justifyContent: 'center',
          padding: 24,
        }}
      >

        <Text style={{ fontSize: 28, marginBottom: 12 }}>
          Reset password
        </Text>

        {authMode === 'request-code' ? (

          // ---------- STEP 1: ask for a code ----------
          <View>

            <Text style={{ marginBottom: 16 }}>
              Enter your email address and we will email you a code.
            </Text>

            <TextInput
              placeholder="Email"
              placeholderTextColor="#AAAAAA"
              autoCapitalize="none"
              keyboardType="email-address"
              value={email}
              onChangeText={setEmail}
              style={{
                borderWidth: 1,
                borderColor: '#888888',
                padding: 12,
                marginBottom: 16,
                color: colors.text,
              }}
            />

            <Button
              title={resetBusy ? 'Sending...' : 'Send code'}
              onPress={handleSendCode}
              disabled={resetBusy}
            />

          </View>

        ) : (

          // ---------- STEP 2: enter the code and a new password ----------
          <View>

            <Text style={{ marginBottom: 16 }}>
              We sent a code to {email.trim()}. Enter it below and choose a
              new password.
            </Text>

            <TextInput
              placeholder="Code from the email"
              placeholderTextColor="#AAAAAA"
              autoCapitalize="none"
              keyboardType="number-pad"
              value={resetCode}
              onChangeText={setResetCode}
              style={{
                borderWidth: 1,
                borderColor: '#888888',
                padding: 12,
                marginBottom: 12,
                color: colors.text,
              }}
            />

            <TextInput
              placeholder="New password (6+ characters)"
              placeholderTextColor="#AAAAAA"
              secureTextEntry
              value={newPassword}
              onChangeText={setNewPassword}
              style={{
                borderWidth: 1,
                borderColor: '#888888',
                padding: 12,
                marginBottom: 16,
                color: colors.text,
              }}
            />

            <Button
              title={resetBusy ? 'Saving...' : 'Change password'}
              onPress={handleResetPassword}
              disabled={resetBusy}
            />

            <View style={{ marginTop: 12 }}>
              <Button
                title="Send a new code"
                onPress={() => setAuthMode('request-code')}
                disabled={resetBusy}
              />
            </View>

          </View>

        )}

        <View style={{ marginTop: 12 }}>
          <Button
            title="Back to log in"
            onPress={() => setAuthMode('login')}
            disabled={resetBusy}
          />
        </View>

      </View>
    );
  }

  return (

    <View
      style={{
        flex: 1,
        justifyContent: 'center',
        padding: 24,
      }}
    >

      <Text
        style={{
          fontSize: 28,
          marginBottom: 24,
        }}
      >
        CalorieTracker
      </Text>


      {/* Email input */}
      <TextInput
        placeholder="Email"
        placeholderTextColor="#AAAAAA"
        autoCapitalize="none"
        keyboardType="email-address"
        value={email}
        onChangeText={setEmail}
        style={{
          borderWidth: 1,
          borderColor: '#888888',
          padding: 12,
          marginBottom: 12,
          color: colors.text,
        }}
      />


      {/* Password input */}
      <TextInput
        placeholder="Password"
        placeholderTextColor="#AAAAAA"
        secureTextEntry
        value={password}
        onChangeText={setPassword}
        style={{
          borderWidth: 1,
          borderColor: '#888888',
          padding: 12,
          marginBottom: 20,
          color: colors.text,
        }}
      />


      {/* Login button */}
      <Button
        title={
          loading
            ? 'Logging in...'
            : 'Log in'
        }
        onPress={handleLogin}
        disabled={loading}
      />

      {/* NEW: starts the forgot-password flow (hidden until the switch
          PASSWORD_RECOVERY_ENABLED above is turned on) */}
      {PASSWORD_RECOVERY_ENABLED && (
        <View style={{ marginTop: 12 }}>
          <Button
            title="Forgot password?"
            onPress={() => setAuthMode('request-code')}
          />
        </View>
      )}

    </View>
  );
}
