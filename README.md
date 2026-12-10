# Lootjes App

Een Next.js-app om een event aan te maken, deelnemers te registreren en lootjes te trekken. De interface is mobile-first en gebruikt Tailwind CSS v4.

## Lokaal ontwikkelen

Vereist Node.js 22.

```bash
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Deployen naar Cloudflare Workers via GitHub

Deze app gebruikt de OpenNext-adapter voor Cloudflare Workers. Cloudflare Pages is bedoeld voor statische Next.js-exporten; voor deze Next.js-app is Workers het geschikte doel.

1. Push de repository naar GitHub. De workflow in `.github/workflows/deploy.yml` deployt bij pushes naar `main`. Pas de branch in dat bestand aan als je een andere productietak gebruikt.
2. Maak in Cloudflare een API-token met rechten om Workers te bewerken en noteer je Cloudflare Account ID.
3. Voeg in GitHub onder **Settings → Secrets and variables → Actions** de secrets `CLOUDFLARE_API_TOKEN` en `CLOUDFLARE_ACCOUNT_ID` toe.
4. Push naar de productietak of start **Deploy to Cloudflare Workers** handmatig vanuit GitHub Actions.

De Worker heet `lootjes-app`. Je kunt de configuratie aanpassen in `wrangler.jsonc`.
De GitHub-workflow leest de publieke Supabase-variabelen uit dit bestand en zet ze ook tijdens `next build`; Next.js bundelt `NEXT_PUBLIC_*`-waarden namelijk in de browsercode op buildtijd.

## Cloudflare lokaal controleren

```bash
npm run preview
```

De standaard Next.js-build en lintcontrole zijn beschikbaar als `npm run build` en `npm run lint`.

## Opslag

Eventgegevens worden in de browser van de organisator opgeslagen. Persoonlijke uitslaglinks werken daardoor alleen in diezelfde browser; ze delen de gegevens niet tussen apparaten.
