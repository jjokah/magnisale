# Hosting

```
magnisale.com      → Cloudflare Worker (static files from apps/web)
app.magnisale.com  → Cloudflare → Tunnel → Google Cloud VM
                                            cloudflared → Caddy → API, workers, Postgres
```

- **The site** is a static Cloudflare Worker, so it stays up if the VM is down.
- **The VM has no public web ports.** `cloudflared` connects out to Cloudflare, and admin SSH goes through Google's IAP.
- **Deploys are automatic.** A push to `main` runs the checks in `.github/workflows/deploy.yml`, then ships whichever of the two changed. Each side stays off until its repo variable is set.
- **A failed platform health check triggers rollback** of the image tags, Compose file and environment. Database migrations only move forward.
- **Backups** are daily disk snapshots scheduled for 14-day retention.

## First-time setup

Do these in order. Steps 1, 3 and 6 change live or billed systems.

### 1. Add the domain to Cloudflare

Create a free Cloudflare account and add `magnisale.com`. Cloudflare scans the existing DNS. Compare its list with Namecheap's **Advanced DNS** page, because a scan can miss records.

Keep these, all set to **DNS only** (grey cloud), or email stops working:

| Name | Type | Value |
|---|---|---|
| `@` | MX | `5 mx1-hosting.jellyfish.systems` |
| `@` | MX | `10 mx2-hosting.jellyfish.systems` |
| `@` | MX | `20 mx3-hosting.jellyfish.systems` |
| `@` | TXT | SPF, starting `v=spf1` |
| `@` | TXT | `google-site-verification=...` |
| `_dmarc` | TXT | `v=DMARC1; p=none;` |
| `default._domainkey` | TXT | DKIM, starting `v=DKIM1` |

Delete the four GitHub `A` records on `@` and the `www` CNAME to `jjokah.github.io`. Then add a **proxied** `AAAA` record: name `www`, value `100::`.

Under **Scrape Shield**, turn off **Email Address Obfuscation**. Leave **Rocket Loader** off. Both rewrite pages, and the platform's security policy would block what they inject.

### 2. Preview the site

```powershell
pnpm --filter @magnisale/web exec wrangler login
pnpm turbo run build --filter=@magnisale/web
pnpm --filter @magnisale/web deploy:preview
```

Open the `workers.dev` address it prints. This touches no domain.

### 3. Switch the nameservers

In Namecheap, under **Domain → Nameservers → Custom DNS**, enter the two nameservers Cloudflare gave you. Wait for Cloudflare to mark the zone **Active**. Send and receive a test email once it is.

### 4. Publish the site

```powershell
pnpm --filter @magnisale/web exec wrangler deploy --env=
```

In Cloudflare, under **Rules → Redirect Rules**, create a rule for `www`: wildcard request URL `https://www.*`, target `https://${1}`, status 301, preserve query string. Turn on **SSL/TLS → Edge Certificates → Always Use HTTPS**.

Delete the preview once the live site looks right:

```powershell
pnpm --filter @magnisale/web exec wrangler delete --env preview
```

### 5. Connect GitHub to Cloudflare

Create an account API token with **Individual Workers Editor** access for `magnisale-web` and **Zone Read** for `magnisale.com`. GitHub Actions publishes versions to the existing Worker. Configure its custom domain during the initial deployment in step 4.

```powershell
gh secret set CLOUDFLARE_API_TOKEN -R jjokah/magnisale
gh variable set CLOUDFLARE_ACCOUNT_ID -R jjokah/magnisale -b "<account id>"
```

### 6. Create the Google Cloud side

The project needs billing enabled. This starts charges for the VM, disk and public IP address.

The project `magnisale` belongs to your personal Google account. A separate gcloud configuration keeps it apart from other projects' defaults:

```powershell
gcloud config configurations create magnisale --no-activate
$env:CLOUDSDK_ACTIVE_CONFIG_NAME = "magnisale"
gcloud auth login
gcloud config set project magnisale
pwsh infra/gcp/setup.ps1
```

The defaults are an `e2-small` in `europe-west1`. Choose the region before this step, because moving the VM later means moving the database. To change it, pass `-Region` and `-Zone`.

### 7. Create the tunnel

In Cloudflare, go to **Zero Trust → Networks → Tunnels** and create a `cloudflared` tunnel named `magnisale`. Copy the token from its install command, then store it:

```powershell
pwsh infra/gcp/set-secret.ps1 CLOUDFLARE_TUNNEL_TOKEN
```

Add a published application route to the tunnel: hostname `app.magnisale.com`, service `http://caddy:80`.

### 8. Turn on platform deploys

Run the `gh variable set` commands that `setup.ps1` printed, then start the first release:

```powershell
gh workflow run deploy.yml -R jjokah/magnisale -f target=platform
```

## Running it

```powershell
# Once per terminal, so gcloud uses the Magnisale account and project
$env:CLOUDSDK_ACTIVE_CONFIG_NAME = "magnisale"

# A shell on the VM
gcloud compute ssh magnisale-platform --zone europe-west1-b --tunnel-through-iap

# Change a setting, such as SMTP_URL or GOOGLE_CLIENT_ID. Applies on the next deploy.
pwsh infra/gcp/set-secret.ps1 SMTP_URL
gh workflow run deploy.yml -R jjokah/magnisale -f target=platform
```

On the VM, logs and status:

```bash
cd /opt/magnisale
sudo docker compose --env-file .env --env-file release.env -f compose.yaml ps
sudo docker compose --env-file .env --env-file release.env -f compose.yaml logs -f api
```

**Restoring a backup:** list snapshots with `gcloud compute snapshots list`, create a disk from one with `gcloud compute disks create`, and swap it in as the VM's boot disk while the VM is stopped. Practise this once before the pilot.

**Rotating secrets:** `set-secret.ps1` refuses the database passwords and `BETTER_AUTH_SECRET`. A database password must also be changed inside Postgres, and a new auth secret signs everyone out.

## Limits to design around

- Cloudflare's free plan caps a request body at 100 MB and waits about 100 seconds for a response. Profiler uploads should send one file per request, and long work belongs in the workers.
- `e2-small` has 2 GB of memory plus 2 GB of swap. If file parsing strains it in milestone 2, stop the VM and change it to `e2-medium`.

## Sign-in and recovery

The public [capabilities endpoint](https://app.magnisale.com/api/v1/meta) returns booleans for `google` and `passwordReset`. They indicate configuration, not the result of a live delivery or sign-in. The sign-in page uses the same flags. Both providers are optional for email and password sign-in.

1. In the [Google Auth Platform](https://console.cloud.google.com/auth/clients?project=magnisale), use a Web application client for Magnisale. Register the exact redirect URI `https://app.magnisale.com/api/auth/callback/google`. Link the [homepage](https://magnisale.com/) and [privacy notice](https://app.magnisale.com/privacy) on the branding screen. Use the existing business contact and check that the audience includes the intended users.
2. Use the hidden prompts in `infra/gcp/set-secret.ps1` for `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `SMTP_URL` and `MAIL_FROM`. Keep the entire existing Secret Manager environment intact. Use a dedicated verified sender and an authenticated TLS connection. Percent-encode special characters in the username and password. Never include credentials in a workflow argument, commit or log.
3. Deploy the platform from `main`. Verify Google sign-in with a designated test identity, including the return to the app. Use a disposable account at a monitored address to verify receipt of one reset link and rejection of reuse. Check that the URL uses the production origin. Delete only the test organisation.
4. Submit a labelled test enquiry from the website and confirm its arrival in the intended inbox. Check provider-side domain restrictions and spam filtering in Web3Forms.

### Google token storage

The first healthy release with the encrypted reader runs `node index.js google-tokens --apply` in the API container. It counts eligible Google access and refresh tokens, processes legacy records in batches and checks for remaining matches. No token contents are printed. The VM records success in `/opt/magnisale/.google-tokens-v1`. An interrupted upgrade is safe to retry. An upgrade failure reports a failed workflow but leaves the healthy release running.

For a read-only check on the VM, run the following command. Add `--apply` to retry the upgrade manually.

```bash
cd /opt/magnisale
sudo docker compose --env-file .env --env-file release.env -f compose.yaml exec -T api node index.js google-tokens
```

Keep `BETTER_AUTH_SECRET` stable and use a release that understands encrypted credentials when rolling back. After restoring an older database snapshot, repeat the read-only check before reopening the service.

## Website reader

Profiler can read a company's website with AI. You choose the provider, and nothing is chosen for you: the reader stays hidden until a provider, a model and a key are set. The consent screen and the privacy notice then name that provider, its country and how it handles the text.

| `AI_PROVIDER` | Before switching it on |
| --- | --- |
| `openai` | Leave data sharing off in the organisation settings. |
| `anthropic` | Nothing to change. |
| `google` | Turn on billing. Google uses text sent on the free tier to improve its products. |
| `openrouter` | Leave input and output logging, and product improvement, off. We ask it to use only zero-retention companies, so some models may be unavailable. |
| `deepseek` | It stores data in China, may train on it and does not say how long it keeps it. Customers are told so. DeepSeek models are also on OpenRouter. |
| `mistral` | Opt out of training in the admin settings. The notice says you have. |
| `grok` | Do not accept credits in exchange for data sharing. |
| `groq` | Nothing to change. |
| `custom` | Any other service that speaks OpenAI's chat format. Also set `AI_BASE_URL`, `AI_PROVIDER_NAME`, `AI_PROVIDER_COUNTRY` and `AI_PROVIDER_HANDLING`. Customers see the last three, so write the last one as full sentences. |

1. Read what customers will be told, in `packages/agent-core/src/providers.ts`, and check it against the provider's current terms. The text was checked on 25 December 2026.
2. Create an API key with the provider and set a monthly spend limit there.
3. Run `pwsh infra/gcp/set-secret.ps1` for each of `AI_PROVIDER`, `AI_MODEL` (the provider's own model ID) and `AI_API_KEY`, then deploy the platform. The workers' log says whether the reader is on, and what is missing if not.
4. Open `/privacy` and check the provider's name. Then read a website with a test organisation and check the suggestions.

To change provider, set the three values again and deploy. Owners are asked to agree to the new provider, and a reading agreed for the old one does not run. To turn the feature off, disable the key with the provider and remove its line from the secret, then deploy.
