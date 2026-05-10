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

If remote deployment is needed again later, manually run the `Build and deploy` workflow from GitHub Actions.

## GitHub Secret

Add this repository secret:

- `DEPLOY_SSH_KEY`: the private SSH key that can log in as `ubuntu` on `141.147.118.120`.

The workflow currently deploys to:

- host: `141.147.118.120`
- user: `ubuntu`
- app path: `/home/ubuntu/language-tool`
- PM2 app: `language-tool`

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
