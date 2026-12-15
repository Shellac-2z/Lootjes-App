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

Events, deelnemers en trekkingen worden in Supabase opgeslagen en zijn daardoor via dezelfde eventlink op verschillende apparaten beschikbaar. Bij het aanmaken vult de organisator ook naam en e-mailadres in en wordt die automatisch als eerste deelnemer toegevoegd, met een eigen persoonlijke link. Persoonlijke uitslaglinks gebruiken de UUID-token van een deelnemer. De organisator is ook een deelnemer en krijgt via diens persoonlijke token toegang tot de kaart “Lootjes trekken”; andere deelnemers krijgen die toegang niet. De beheertoken blijft nodig voor deelnemersbeheer.

Voer de SQL-migraties in `supabase/migrations/` op tijdstempelvolgorde uit in de Supabase SQL Editor voordat je de bijbehorende appversie deployt. De migraties voegen de eventopslag, verlanglijstitems, reserveringen, kinderverlanglijstjes en eventmetadata toe en schakelen rechtstreekse tabeltoegang via de publieke API uit.

Voor bestaande events die nog alleen in browseropslag staan: open na de deploy de eventlink op het oorspronkelijke apparaat. De pagina biedt daar een eenmalige knop om de deelnemers en persoonlijke tokens naar Supabase over te zetten. De oude trekking wordt niet overgezet; trek na import opnieuw lootjes. Bewaar en deel de beheerlink alleen met organisatoren.

Deelnemers beheren hun eigen verlanglijst via hun persoonlijke link. Items kunnen worden toegevoegd, aangepast, verwijderd en versleept; op mobiele apparaten zijn er ook pijlknoppen om de volgorde aan te passen. Links in verlanglijstitems zijn aanklikbaar. Alleen de maker kan een item aanpassen of verwijderen.

Reserveringsstatussen en reserveringsknoppen zijn alleen beschikbaar voor deelnemers die hun persoonlijke link hebben geopend. De eigenaar van een verlanglijst ziet niet welke eigen items zijn gereserveerd. De reserveraar wordt niet opgeslagen of getoond; iedere andere deelnemer kan een reservering plaatsen of ongedaan maken.

Op de centrale eventpagina staat ook een aparte sectie voor kinderverlanglijstjes. Deelnemers met hun persoonlijke link kunnen kinderen en wensen toevoegen. Alleen de deelnemer die een kind heeft aangemaakt kan dat kind verwijderen; alleen de maker van een item kan dat item aanpassen of verwijderen. De maker van een kinderverlanglijst ziet geen reserveringsstatussen voor die lijst.

Voer ook `20261213135400_wishlist_permissions_children.sql` uit in de Supabase SQL Editor voordat je deze appversie deployt. De migratie voegt kinderverlanglijstjes toe en vervangt de openbare event- en reserverings-RPC’s door token-gecontroleerde varianten.

Bij het aanmaken van een event kunnen nu ook de datum en het cadeaubudget in euro worden ingevuld. Beide velden zijn optioneel. Voer hiervoor `20261213205000_event_date_and_budget.sql` uit na de eerdere migraties; de datum en het budget worden daarna op de centrale en persoonlijke eventpagina getoond.

De centrale eventpagina heeft ook een anonieme groepschat. Voer hiervoor `20261214204000_anonieme_groepschat.sql` uit na de eventmetadata-migratie. Iedereen met de eventlink kan berichten lezen; alleen geregistreerde deelnemers met hun persoonlijke link kunnen berichten plaatsen. Namen worden niet getoond.

Voer daarna `20261214205000_chat_afzenderherkenning.sql` uit om eigen berichten rechts en ontvangen berichten links te tonen. Deelnemers-ID's worden hiervoor intern opgeslagen, maar nooit aan andere deelnemers getoond; de chat gebruikt de persoonlijke token om alleen voor de betreffende deelnemer eigen berichten te markeren.

Voer daarna `20261214210800_event_locatie_en_deelnemersnaam.sql` uit. Deze migratie voegt de optionele eventlocatie toe, werkt de eventaanmaak- en metadata-RPC's bij en voegt een token-beveiligde RPC toe om de eigen deelnemersnaam op de centrale eventpagina te tonen. De locatie kan bij het aanmaken worden ingevuld; datum, locatie en cadeaubudget worden daar als aparte kaarten weergegeven.

Voer daarna `20261215113000_eten_drinken_regelen.sql` uit voor de kaart “Eten & drinken regelen”. De migratie maakt de items en reserveringen aan en biedt token-beveiligde RPC's voor toevoegen, reserveren, aanpassen, verwijderen en slepen tussen categorieën.

Voer daarna `20261218170000_organisator_deelnemer_rechten.sql` uit. Nieuwe events koppelen de organisator automatisch aan diens deelnemer. Open voor een bestaand event de centrale pagina met beheertoegang en kies in de kaart “Lootjes trekken” welke deelnemer de organisator is; persoonlijke links van andere deelnemers krijgen deze rechten niet.
