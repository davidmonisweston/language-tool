# Deployment

[Vercel](https://vercel.com/) serves [Dutch Practice Lab](https://language.informededucation.com) from the `language-tool` project. Its production branch is `main`. Treat pushes to that branch as live releases. Check the Production Deployment card for the domain, status and source commit.

The manual GitHub Actions workflow in `.github/workflows/deploy.yml` runs `npm run check`. The old Oracle VM and PM2 deployment have been retired. The workflow no longer needs `DEPLOY_SSH_KEY`.

## When sign-in fails

1. Open the [sign-in page](https://language.informededucation.com/sign-in). A working form only confirms that the web app loads.
2. Check the Supabase project matching Vercel's production `NEXT_PUBLIC_SUPABASE_URL`. The linked project was named `dpl-staging` during the December 2026 recovery. Verify the project ref before making changes.
3. If paused, select **Resume project** in Supabase and wait for restoration. DNS can recover before Auth is ready. Check that `/auth/v1/settings` responds with HTTP 200 using the project's public API key.
4. Request one new link and open it in the same browser profile. Check for onboarding or the dashboard. If delivery fails, check Auth logs, email rate limits and SMTP settings. If the redirect fails, check the site URL and allowed callback URL against `https://language.informededucation.com/callback`.
5. Verify a lesson opens. Check the cohort landing page separately before sharing an invitation.

## Local development

Run `npm run dev:local` or `.\start-dev.ps1` and visit http://localhost:3001. Check which database the local environment points to before running tests that write data.
