export const auth = {
  errors: {
    missingEmail: "Please enter your email address.",
    rateLimited: "Too many link requests. Check your inbox for the latest link or wait a few minutes before trying again.",
    unavailable: "We can’t reach the sign-in service right now. Please try again in a few minutes.",
    sendFailed: "Could not send the link. Check your email address and try again.",
    callbackFailed: "This link didn’t work. Request a new link and open it in this browser on this device.",
  },
  signIn: {
    heading: "Sign in to continue your practice.",
    emailLabel: "Email address",
    emailPlaceholder: "you@example.com",
    emailSent: "Check your email — we sent you a sign-in link. Open it in this browser on this device.",
    submitIdle: "Send sign-in link",
    submitPending: "Sending…",
    noAccount: "No account yet?",
    createAccountLink: "Create one",
  },
  signUp: {
    heading: "Create a free account to start practising Dutch.",
    emailLabel: "Email address",
    emailPlaceholder: "you@example.com",
    emailSent: "Check your email — we sent you a link to activate your account. Open it in this browser on this device.",
    submitIdle: "Create account",
    submitPending: "Sending…",
    alreadyAccount: "Already have an account?",
    signInLink: "Sign in",
  },
} as const;
