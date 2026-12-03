<script lang="ts">
  import { page } from '$app/stores';
  import { authApi } from '$lib/api/auth.api';
  import { ApiError } from '$lib/api/client';
  import { pushToast } from '$lib/stores';
  import {
    validateConfirmPassword,
    validateRegisterPassword,
  } from '$lib/validation/auth.validation';
  import { Alert, AuthShell, Button, Icon, PasswordInput } from '$ui';

  const token = $derived($page.url.searchParams.get('token')?.trim() ?? '');
  const verifiedEmail = $derived($page.url.searchParams.get('email')?.trim() ?? '');

  let newPassword = $state('');
  let confirmPassword = $state('');
  let touched = $state({ newPassword: false, confirmPassword: false });
  let fieldErrors = $state<{ newPassword?: string; confirmPassword?: string }>({});
  let formError = $state<string | null>(null);
  let isSubmitting = $state(false);
  let resetSuccess = $state(false);
  let successMessage = $state('');

  function validateField(field: 'newPassword' | 'confirmPassword'): string | undefined {
    const next = { ...fieldErrors };
    const message =
      field === 'newPassword'
        ? validateRegisterPassword(newPassword)
        : validateConfirmPassword(newPassword, confirmPassword);
    if (message) {
      next[field] = message;
    } else {
      delete next[field];
    }
    fieldErrors = next;
    return message;
  }

  async function handleSubmit(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    formError = null;
    touched = { newPassword: true, confirmPassword: true };

    if (!token) {
      formError = 'OTP verification is required before resetting your password. Please request a new OTP.';
      return;
    }

    const pErr = validateField('newPassword');
    const cErr = validateField('confirmPassword');
    if (pErr || cErr) {
      return;
    }

    isSubmitting = true;
    try {
      const res = await authApi.resetPassword({
        token,
        newPassword,
        confirmPassword,
      });
      resetSuccess = true;
      successMessage =
        res.message || 'Your password has been updated. You can now sign in with your new password.';
      pushToast({
        tone: 'success',
        title: 'Password Reset Complete',
        message: 'You can now sign in with your new password.',
      });
    } catch (err) {
      if (err instanceof ApiError) {
        formError = err.message;
        fieldErrors = {
          newPassword: err.fieldErrors.newPassword,
          confirmPassword: err.fieldErrors.confirmPassword,
        };
      } else {
        formError = 'Unable to reset password right now. Please try again.';
      }
    } finally {
      isSubmitting = false;
    }
  }
</script>

<svelte:head>
  <title>Reset Password · Collab47</title>
</svelte:head>

<AuthShell
  title="Set a new password"
  subtitle={verifiedEmail
    ? `OTP verified for ${verifiedEmail}. Choose and confirm your new password below.`
    : 'Choose and confirm a strong password to protect your Collab47 account.'}
  heroTagline="Fresh Credentials, Same Verified Portfolio."
>
  <!-- 3-Step Recovery Progress Strip -->
  <div class="mb-5 flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-2 text-[11px] font-bold">
    <span class="flex items-center gap-1.5 text-emerald-700">
      <span class="inline-flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 text-[10px] text-white">
        ✓
      </span>
      <span>Email</span>
    </span>
    <span class="h-px flex-1 bg-emerald-200"></span>
    <span class="flex items-center gap-1.5 text-emerald-700">
      <span class="inline-flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 text-[10px] text-white">
        ✓
      </span>
      <span>OTP Verified</span>
    </span>
    <span class="h-px flex-1 bg-slate-200"></span>
    <span class="flex items-center gap-1.5 {resetSuccess ? 'text-emerald-700' : 'text-[#6D28D9]'}">
      <span
        class="inline-flex h-5 w-5 items-center justify-center rounded-full text-[10px] {resetSuccess
          ? 'bg-emerald-500 text-white'
          : 'bg-[#7C3AED] text-white'}"
      >
        {resetSuccess ? '✓' : '3'}
      </span>
      <span>New Password</span>
    </span>
  </div>

  {#if resetSuccess}
    <div class="flex flex-col gap-4">
      <Alert tone="success" title="Password updated">
        {successMessage}
      </Alert>

      <Button variant="primary" size="lg" fullWidth href="/login">
        <Icon name="log-in" size={18} />
        <span>Sign In with New Password</span>
      </Button>
    </div>
  {:else if !token}
    <div class="flex flex-col gap-4">
      <Alert tone="error" title="OTP verification required">
        Please enter your email and verify the 6-digit OTP first before setting a new password.
      </Alert>

      <Button variant="primary" size="lg" fullWidth href="/forgot-password">
        <Icon name="mail" size={18} />
        <span>Go to Forgot Password</span>
      </Button>
    </div>
  {:else}
    <form class="flex flex-col gap-4" onsubmit={handleSubmit} novalidate>
      {#if formError}
        <Alert tone="error" title="Password reset failed">{formError}</Alert>
      {/if}

      <PasswordInput
        id="reset-new-password"
        label="New Password"
        bind:value={newPassword}
        placeholder="Min 8 chars, uppercase, number & symbol"
        autocomplete="new-password"
        showStrengthMeter
        required
        error={touched.newPassword || fieldErrors.newPassword ? fieldErrors.newPassword : undefined}
        oninput={(val) => {
          newPassword = val;
          touched = { ...touched, newPassword: true };
          formError = null;
          validateField('newPassword');
          if (touched.confirmPassword) validateField('confirmPassword');
        }}
        onblur={() => {
          touched = { ...touched, newPassword: true };
          validateField('newPassword');
        }}
      />

      <PasswordInput
        id="reset-confirm-password"
        label="Confirm Password"
        bind:value={confirmPassword}
        placeholder="Re-enter your new password"
        autocomplete="new-password"
        required
        error={touched.confirmPassword || fieldErrors.confirmPassword
          ? fieldErrors.confirmPassword
          : undefined}
        oninput={(val) => {
          confirmPassword = val;
          touched = { ...touched, confirmPassword: true };
          formError = null;
          validateField('confirmPassword');
        }}
        onblur={() => {
          touched = { ...touched, confirmPassword: true };
          validateField('confirmPassword');
        }}
      />

      <Button type="submit" variant="primary" size="lg" fullWidth loading={isSubmitting}>
        <Icon name="shield-check" size={18} />
        <span>Update Password</span>
      </Button>
    </form>
  {/if}

  {#snippet footer()}
    Need a new OTP?
    <a href="/forgot-password" class="font-semibold text-logo-saffron hover:text-logo-green">
      Request another code
    </a>
  {/snippet}
</AuthShell>
