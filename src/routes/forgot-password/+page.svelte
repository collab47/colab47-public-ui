<script lang="ts">
  import { onDestroy, onMount, tick } from 'svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';
  import { authApi } from '$lib/api/auth.api';
  import { ApiError } from '$lib/api/client';
  import { pushToast } from '$lib/stores';
  import { validateEmail } from '$lib/validation/auth.validation';
  import { Alert, AuthShell, Button, Icon, Input } from '$ui';

  let step = $state<'email' | 'otp'>('email');
  let email = $state('');
  let touched = $state(false);
  let fieldError = $state<string | undefined>(undefined);
  let formError = $state<string | null>(null);
  let infoMessage = $state<string | null>(null);
  let isSendingOtp = $state(false);
  let isVerifyingOtp = $state(false);

  // 6-digit OTP state
  let otpDigits = $state<string[]>(['', '', '', '', '', '']);
  let otpInputEls = $state<Array<HTMLInputElement | null>>([null, null, null, null, null, null]);
  let resendCooldown = $state(0);
  let cooldownTimer: ReturnType<typeof setInterval> | null = null;

  const otpCode = $derived(otpDigits.join(''));
  const isOtpComplete = $derived(/^\d{6}$/.test(otpCode));

  function startResendCooldown(seconds = 30): void {
    if (cooldownTimer) clearInterval(cooldownTimer);
    resendCooldown = seconds;
    cooldownTimer = setInterval(() => {
      if (resendCooldown <= 1) {
        resendCooldown = 0;
        if (cooldownTimer) {
          clearInterval(cooldownTimer);
          cooldownTimer = null;
        }
      } else {
        resendCooldown -= 1;
      }
    }, 1000);
  }

  onMount(() => {
    const queryEmail = $page.url.searchParams.get('email')?.trim();
    if (queryEmail) {
      email = queryEmail;
    }
  });

  onDestroy(() => {
    if (cooldownTimer) clearInterval(cooldownTimer);
  });

  function handleEmailInput(val: string): void {
    touched = true;
    formError = null;
    fieldError = validateEmail(val);
  }

  async function requestOtp(normalizedEmail: string, isResend = false): Promise<void> {
    isSendingOtp = true;
    formError = null;
    try {
      const res = await authApi.forgotPassword(normalizedEmail);
      email = normalizedEmail;
      step = 'otp';
      otpDigits = ['', '', '', '', '', ''];
      infoMessage =
        res.message ||
        'If an account exists with this email address, a 6-digit password reset OTP has been sent.';
      startResendCooldown(30);
      pushToast({
        tone: 'success',
        title: isResend ? 'New OTP Sent' : 'OTP Sent to Email',
        message: `Check ${normalizedEmail} for your 6-digit verification code.`,
      });
      await tick();
      otpInputEls[0]?.focus();
    } catch (err) {
      formError =
        err instanceof ApiError
          ? err.message
          : 'Unable to send OTP right now. Please try again shortly.';
    } finally {
      isSendingOtp = false;
    }
  }

  async function handleSendOtpSubmit(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    touched = true;
    formError = null;
    fieldError = validateEmail(email);

    if (fieldError) {
      return;
    }

    await requestOtp(email.trim().toLowerCase(), false);
  }

  function handleOtpInput(index: number, event: Event): void {
    const input = event.currentTarget as HTMLInputElement;
    const digitsOnly = input.value.replace(/\D/g, '');
    formError = null;

    if (!digitsOnly) {
      otpDigits = otpDigits.map((d, i) => (i === index ? '' : d));
      return;
    }

    if (digitsOnly.length > 1) {
      const next = [...otpDigits];
      for (let offset = 0; offset < digitsOnly.length && index + offset < 6; offset += 1) {
        next[index + offset] = digitsOnly[offset] ?? '';
      }
      otpDigits = next;
      const focusIdx = Math.min(5, index + digitsOnly.length);
      otpInputEls[focusIdx]?.focus();
      return;
    }

    otpDigits = otpDigits.map((d, i) => (i === index ? digitsOnly : d));
    if (index < 5) {
      otpInputEls[index + 1]?.focus();
    }
  }

  function handleOtpKeydown(index: number, event: KeyboardEvent): void {
    if (event.key === 'Backspace') {
      if (otpDigits[index]) {
        otpDigits = otpDigits.map((d, i) => (i === index ? '' : d));
      } else if (index > 0) {
        otpDigits = otpDigits.map((d, i) => (i === index - 1 ? '' : d));
        otpInputEls[index - 1]?.focus();
      }
      event.preventDefault();
    } else if (event.key === 'ArrowLeft' && index > 0) {
      otpInputEls[index - 1]?.focus();
    } else if (event.key === 'ArrowRight' && index < 5) {
      otpInputEls[index + 1]?.focus();
    }
  }

  function handleOtpPaste(event: ClipboardEvent): void {
    const pasted = event.clipboardData?.getData('text') ?? '';
    const digits = pasted.replace(/\D/g, '').slice(0, 6);
    if (!digits) return;
    event.preventDefault();
    formError = null;
    const next = ['', '', '', '', '', ''];
    for (let i = 0; i < digits.length; i += 1) {
      next[i] = digits[i] ?? '';
    }
    otpDigits = next;
    const focusIdx = Math.min(5, digits.length);
    otpInputEls[focusIdx]?.focus();
  }

  async function handleVerifyOtpSubmit(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    formError = null;

    if (!isOtpComplete) {
      formError = 'Please enter all 6 digits of the OTP sent to your email.';
      return;
    }

    isVerifyingOtp = true;
    const normalizedEmail = email.trim().toLowerCase();
    try {
      const res = await authApi.verifyResetOtp({
        email: normalizedEmail,
        otp: otpCode,
      });
      pushToast({
        tone: 'success',
        title: 'OTP Verified',
        message: 'Now set your new password below.',
      });
      await goto(
        `/reset-password?token=${encodeURIComponent(res.resetToken)}&email=${encodeURIComponent(normalizedEmail)}`,
      );
    } catch (err) {
      formError =
        err instanceof ApiError
          ? err.message
          : 'Invalid or expired OTP. Please try again or request a new code.';
    } finally {
      isVerifyingOtp = false;
    }
  }
</script>

<svelte:head>
  <title>Forgot Password · Collab47</title>
</svelte:head>

<AuthShell
  title={step === 'email' ? 'Forgot your password?' : 'Enter verification OTP'}
  subtitle={step === 'email'
    ? 'Enter your registered email address and we will send you a 6-digit OTP.'
    : `We sent a 6-digit verification code to ${email}. Enter it below to reset your password.`}
  heroTagline="Secure Recovery for Your Proof of Work."
>
  <!-- 3-Step Recovery Progress Strip -->
  <div class="mb-5 flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-2 text-[11px] font-bold">
    <span class="flex items-center gap-1.5 {step === 'email' ? 'text-[#6D28D9]' : 'text-emerald-700'}">
      <span
        class="inline-flex h-5 w-5 items-center justify-center rounded-full text-[10px] {step === 'email'
          ? 'bg-[#7C3AED] text-white'
          : 'bg-emerald-500 text-white'}"
      >
        {step === 'email' ? '1' : '✓'}
      </span>
      <span>Email</span>
    </span>
    <span class="h-px flex-1 bg-slate-200"></span>
    <span class="flex items-center gap-1.5 {step === 'otp' ? 'text-[#6D28D9]' : 'text-slate-400'}">
      <span
        class="inline-flex h-5 w-5 items-center justify-center rounded-full text-[10px] {step === 'otp'
          ? 'bg-[#7C3AED] text-white'
          : 'bg-slate-200 text-slate-600'}"
      >
        2
      </span>
      <span>Verify OTP</span>
    </span>
    <span class="h-px flex-1 bg-slate-200"></span>
    <span class="flex items-center gap-1.5 text-slate-400">
      <span class="inline-flex h-5 w-5 items-center justify-center rounded-full bg-slate-200 text-[10px] text-slate-600">
        3
      </span>
      <span>Reset Password</span>
    </span>
  </div>

  {#if step === 'otp'}
    <form class="flex flex-col gap-4" onsubmit={handleVerifyOtpSubmit} novalidate>
      {#if formError}
        <Alert tone="error" title="OTP verification failed">{formError}</Alert>
      {:else if infoMessage}
        <Alert tone="success" title="Check your email inbox">{infoMessage}</Alert>
      {/if}

      <div class="flex flex-col gap-2">
        <label for="otp-digit-0" class="text-xs font-bold tracking-wide text-slate-700 uppercase">
          6-Digit OTP Code
        </label>
        <div class="grid grid-cols-6 gap-2 sm:gap-2.5" onpaste={handleOtpPaste}>
          {#each otpDigits as digit, idx (idx)}
            <input
              id="otp-digit-{idx}"
              bind:this={otpInputEls[idx]}
              type="text"
              inputmode="numeric"
              pattern="[0-9]*"
              maxlength="6"
              autocomplete={idx === 0 ? 'one-time-code' : 'off'}
              value={digit}
              oninput={(e) => handleOtpInput(idx, e)}
              onkeydown={(e) => handleOtpKeydown(idx, e)}
              aria-label="OTP digit {idx + 1}"
              class="h-12 w-full rounded-xl border border-slate-300 bg-white text-center text-lg font-extrabold text-slate-900 shadow-2xs transition focus:border-[#7C3AED] focus:ring-2 focus:ring-[#7C3AED]/20 focus:outline-none sm:h-13 sm:text-xl"
            />
          {/each}
        </div>
        <p class="text-xs text-slate-500">
          The code expires in <strong>10 minutes</strong>. Check Spam or Promotions if you do not see it.
        </p>
      </div>

      <Button
        type="submit"
        variant="primary"
        size="lg"
        fullWidth
        loading={isVerifyingOtp}
        disabled={!isOtpComplete}
      >
        <Icon name="shield-check" size={18} />
        <span>Verify OTP &amp; Continue</span>
      </Button>

      <div class="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
        <button
          type="button"
          disabled={resendCooldown > 0 || isSendingOtp}
          onclick={() => void requestOtp(email.trim().toLowerCase(), true)}
          class="cursor-pointer font-bold text-[#6D28D9] transition hover:underline disabled:cursor-not-allowed disabled:text-slate-400 disabled:no-underline"
        >
          {#if isSendingOtp}
            Sending new OTP...
          {:else if resendCooldown > 0}
            Resend OTP in {resendCooldown}s
          {:else}
            Resend OTP
          {/if}
        </button>

        <button
          type="button"
          onclick={() => {
            step = 'email';
            formError = null;
            infoMessage = null;
            otpDigits = ['', '', '', '', '', ''];
          }}
          class="cursor-pointer font-semibold text-slate-600 transition hover:text-slate-900 hover:underline"
        >
          Change email address
        </button>
      </div>
    </form>
  {:else}
    <form class="flex flex-col gap-4" onsubmit={handleSendOtpSubmit} novalidate>
      {#if formError}
        <Alert tone="error" title="Request failed">{formError}</Alert>
      {/if}

      <Input
        id="forgot-email"
        label="Email Address"
        type="email"
        icon="mail"
        bind:value={email}
        placeholder="name@example.com"
        autocomplete="email"
        required
        error={touched ? fieldError : undefined}
        oninput={handleEmailInput}
        onblur={() => {
          touched = true;
          fieldError = validateEmail(email);
        }}
      />

      <Button type="submit" variant="primary" size="lg" fullWidth loading={isSendingOtp}>
        <Icon name="mail" size={18} />
        <span>Send 6-Digit OTP</span>
      </Button>
    </form>
  {/if}

  {#snippet footer()}
    Remembered your password?
    <a href="/login" class="font-semibold text-logo-saffron hover:text-logo-green">
      Sign in here
    </a>
  {/snippet}
</AuthShell>
