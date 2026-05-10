# Deployment

Production deploys are intended to build in GitHub Actions and deploy the compiled app to the small VM. The current workflow keeps compatibility with the server's existing PM2 `next start --port 3000` production config.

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
