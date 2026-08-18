# Deployment

Production deploys are currently paused. The app is intended to run locally during development, and the VM should not be treated as the active runtime target.

The GitHub Actions deploy workflow is manual-only via `workflow_dispatch`; pushes to `main` do not deploy.

## Local Development

Run the local app with:

```powershell
npm run dev:local
```

That starts Next on:

- `http://localhost:3001`

The existing helper script also starts the same local dev server:

```powershell
.\start-dev.ps1
```

## Remote Status

The `language-tool` PM2 process on the VM has been deleted and the empty PM2 process list saved, so `language.informededucation.com` is no longer expected to serve this app.

## Where this actually runs

**Vercel.** `language.informededucation.com` is a CNAME to Vercel and the live
site answers with `server: Vercel`.

The old self-hosted path is gone. It deployed over SSH to an Oracle micro at
`141.147.118.120` and ran under PM2 there. As of 18 Aug 2026 that was doubly
dead: the site had already moved to Vercel, and on the box itself PM2 reported
zero online processes, so the app was not running there either. The rest of the
web estate moved to a new server on 17 Aug 2026 and the micro is being retired.

The `deploy` job was therefore **removed** from the workflow rather than
repointed at the new server — sending builds to a second machine that also does
not serve this site would only have moved the problem. The workflow now only
verifies (`npm run check`). Git history holds the old job if a self-hosted path
is ever wanted again; it would need the new host, not the address above.

No `DEPLOY_SSH_KEY` secret is needed any more, and it should be revoked from the
repository settings if it is still present.

## Preserved Server Files

The deploy intentionally does not overwrite:

- `.env.local`
- `.env.*.local`
- `data/app-state.json`
- `ecosystem.config.js`

Those are treated as server-local runtime/state files.

## Flow

On push to `main`, GitHub Actions:

1. runs `npm ci`
2. runs `npm run typecheck`
3. runs `npm run build`
4. uploads a tarball to the VM
5. syncs files into `/home/ubuntu/language-tool`
6. runs `npm ci --omit=dev`
7. restarts `pm2` app `language-tool`

Manual deploys can also be started from the workflow dispatch button in GitHub.
