"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import {
  beheerTokenStorageKey,
  formatteerCadeauBudget,
  formatteerEventDatum,
  eventNaamUitId,
  eventStorageKey,
  haalEigenDeelnemerNaamOp,
  haalEventOp,
  importeerLokaalEvent,
  isUuid,
  leesLokaalEventData,
  persoonlijkeTokenStorageKey,
  registreerDeelnemer,
  stelReserveringIn,
  stelEventOrganisatorIn,
  stelKinderReserveringIn,
  trekLootjes,
  voegKindItemToe,
  voegKindToe as maakKindAan,
  wijzigKindItem,
  verwijderDeelnemer,
  verwijderKind,
  verwijderKindItem,
  type EventData,
  type LokaalEventData,
} from "../event-data";
import EventChat from "../event-chat";
import EventFood from "../event-food";
import WishlistText from "../wishlist-text";

type LaadStatus = "laden" | "klaar" | "niet-gevonden" | "fout";

export default function EventClient({ eventId }: { eventId: string }) {
  const searchParams = useSearchParams();
  const persoonlijkeTokenUitQuery = searchParams.get("persoonlijk");
  const [eventData, setEventData] = useState<EventData | null>(null);
  const [lokaleData, setLokaleData] = useState<LokaalEventData | null>(null);
  const [status, setStatus] = useState<LaadStatus>("laden");
  const [appOrigin, setAppOrigin] = useState("");
  const [beheerToken, setBeheerToken] = useState<string | null>(null);
  const [naam, setNaam] = useState("");
  const [email, setEmail] = useState("");
  const [melding, setMelding] = useState("");
  const [persoonlijkeNaam, setPersoonlijkeNaam] = useState<string | null>(null);
  const [persoonlijkeNaamFout, setPersoonlijkeNaamFout] = useState(false);
  const [persoonlijkeToken, setPersoonlijkeToken] = useState<string | null>(null);
  const [organisatorDeelnemerId, setOrganisatorDeelnemerId] = useState("");
  const [kindNaam, setKindNaam] = useState("");
  const [nieuweKinderItems, setNieuweKinderItems] = useState<
    Record<string, string>
  >({});
  const [bewerkenKindItemId, setBewerkenKindItemId] = useState<string | null>(
    null
  );
  const [bewerkKindItemTekst, setBewerkKindItemTekst] = useState("");
  const [bezig, setBezig] = useState(false);
  const [verversVersie, setVerversVersie] = useState(0);
  const [bevestigOpnieuwTrekken, setBevestigOpnieuwTrekken] = useState(false);
  const annuleerOpnieuwTrekkenRef = useRef<HTMLButtonElement>(null);

  const laadEvent = useCallback(async (isActief: () => boolean) => {
    await Promise.resolve();
    try {
      const url = new URL(window.location.href);
      setAppOrigin(url.origin);
      const tokenUitUrl = url.searchParams.get("beheer");
      const persoonlijkeTokenUitUrl = url.searchParams.get("persoonlijk");
      const heeftPersoonlijkeQuery = url.searchParams.has("persoonlijk");
      let huidigePersoonlijkeToken = isUuid(persoonlijkeTokenUitUrl)
        ? persoonlijkeTokenUitUrl
        : null;
      let huidigeBeheerToken: string | null = null;

      if (isUuid(tokenUitUrl)) {
        huidigeBeheerToken = tokenUitUrl;
        try {
          window.localStorage.setItem(
            beheerTokenStorageKey(eventId),
            tokenUitUrl
          );
        } catch (error) {
          console.error("De beheertoken kon niet lokaal worden bewaard.", error);
        }
      } else if (
        !url.searchParams.has("beheer") &&
        !heeftPersoonlijkeQuery
      ) {
        const opgeslagenToken = window.localStorage.getItem(
          beheerTokenStorageKey(eventId)
        );
        huidigeBeheerToken = isUuid(opgeslagenToken) ? opgeslagenToken : null;
      }

      if (huidigePersoonlijkeToken) {
        try {
          window.localStorage.setItem(
            persoonlijkeTokenStorageKey(eventId),
            huidigePersoonlijkeToken
          );
        } catch (error) {
          console.error(
            "De persoonlijke token kon niet lokaal worden bewaard.",
            error
          );
        }
      } else {
        const opgeslagenPersoonlijkeToken = window.localStorage.getItem(
          persoonlijkeTokenStorageKey(eventId)
        );
        huidigePersoonlijkeToken = isUuid(opgeslagenPersoonlijkeToken)
          ? opgeslagenPersoonlijkeToken
          : null;
      }

      if (
        url.searchParams.has("beheer") ||
        (url.searchParams.has("persoonlijk") && !huidigePersoonlijkeToken)
      ) {
        url.searchParams.delete("beheer");
        if (!huidigePersoonlijkeToken) {
          url.searchParams.delete("persoonlijk");
        }
        window.history.replaceState(
          null,
          "",
          `${url.pathname}${url.search}${url.hash}`
        );
      }

      const opgehaaldEvent = await haalEventOp(
        eventId,
        huidigeBeheerToken,
        huidigePersoonlijkeToken
      );
      if (!isActief()) {
        return;
      }

      const bevestigdPersoonlijkeToken =
        opgehaaldEvent?.reserveringenZichtbaar
          ? huidigePersoonlijkeToken
          : null;
      if (huidigePersoonlijkeToken && !bevestigdPersoonlijkeToken) {
        try {
          window.localStorage.removeItem(persoonlijkeTokenStorageKey(eventId));
        } catch (error) {
          console.error(
            "De ongeldige persoonlijke token kon niet lokaal worden verwijderd.",
            error
          );
        }
      }

      let opgehaaldePersoonlijkeNaam: string | null = null;
      let persoonlijkeNaamKonNietWordenOpgeladen = false;
      if (opgehaaldEvent && bevestigdPersoonlijkeToken) {
        try {
          opgehaaldePersoonlijkeNaam = await haalEigenDeelnemerNaamOp(
            eventId,
            bevestigdPersoonlijkeToken
          );
          persoonlijkeNaamKonNietWordenOpgeladen =
            opgehaaldePersoonlijkeNaam === null;
        } catch (error) {
          console.error("De deelnemersnaam kon niet worden opgehaald.", error);
          persoonlijkeNaamKonNietWordenOpgeladen = true;
        }
      }
      if (!isActief()) {
        return;
      }

      setBeheerToken(huidigeBeheerToken);
      setPersoonlijkeToken(bevestigdPersoonlijkeToken);
      setPersoonlijkeNaam(opgehaaldePersoonlijkeNaam);
      setPersoonlijkeNaamFout(persoonlijkeNaamKonNietWordenOpgeladen);
      if (opgehaaldEvent) {
        setEventData(opgehaaldEvent);
        setLokaleData(null);
        setStatus("klaar");
        return;
      }

      setEventData(null);
      setPersoonlijkeNaam(null);
      setPersoonlijkeNaamFout(false);
      setLokaleData(
        leesLokaalEventData(
          window.localStorage.getItem(eventStorageKey(eventId))
        )
      );
      setStatus("niet-gevonden");
    } catch (error) {
      if (!isActief()) {
        return;
      }
      console.error("Het event kon niet uit Supabase worden geladen.", error);
      setPersoonlijkeNaam(null);
      setPersoonlijkeNaamFout(false);
      setStatus("fout");
    }
  }, [eventId]);

  useEffect(() => {
    let actief = true;
    void Promise.resolve().then(() => laadEvent(() => actief));
    return () => {
      actief = false;
    };
  }, [
    laadEvent,
    verversVersie,
    persoonlijkeTokenUitQuery,
  ]);

  useEffect(() => {
    if (!bevestigOpnieuwTrekken) {
      return;
    }

    annuleerOpnieuwTrekkenRef.current?.focus();
    function sluitBijEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setBevestigOpnieuwTrekken(false);
      }
    }
    document.addEventListener("keydown", sluitBijEscape);
    return () => document.removeEventListener("keydown", sluitBijEscape);
  }, [bevestigOpnieuwTrekken]);

  async function registreer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const nieuweNaam = naam.trim();
    const nieuwEmail = email.trim();
    if (!nieuweNaam || !nieuwEmail) {
      setMelding("Vul een naam en e-mailadres in.");
      return;
    }

    setBezig(true);
    setMelding("");
    let registratieVoltooid = false;
    try {
      const token = await registreerDeelnemer(
        eventId,
        nieuweNaam,
        nieuwEmail
      );
      registratieVoltooid = true;
      const isBeheerder = eventData?.isBeheerder === true;
      const tokenVoorEvent = isBeheerder ? persoonlijkeToken : token;
      if (!isBeheerder) {
        setPersoonlijkeToken(token);
        try {
          window.localStorage.setItem(
            persoonlijkeTokenStorageKey(eventId),
            token
          );
        } catch (error) {
          console.error(
            "De persoonlijke token kon niet lokaal worden bewaard.",
            error
          );
        }
      }
      const opgehaaldEvent = await haalEventOp(
        eventId,
        beheerToken,
        tokenVoorEvent
      );
      if (!opgehaaldEvent) {
        throw new Error("Het event kon na registratie niet worden teruggelezen.");
      }
      setEventData(opgehaaldEvent);
      setNaam("");
      setEmail("");
      setMelding("Deelnemer opgeslagen in Supabase.");
    } catch (error) {
      if (registratieVoltooid) {
        console.error(
          "De deelnemer is opgeslagen, maar het event kon niet worden vernieuwd.",
          error
        );
        setMelding(
          "De deelnemer is opgeslagen, maar de pagina kon niet worden vernieuwd. Ververs om de wijzigingen te laden."
        );
      } else {
        console.error("De deelnemer kon niet in Supabase worden opgeslagen.", error);
        setMelding(
          "De deelnemer kon niet worden opgeslagen. Controleer je verbinding en probeer opnieuw."
        );
      }
    } finally {
      setBezig(false);
    }
  }

  async function verwijder(deelnemerId: string) {
    if (!beheerToken) {
      setMelding("Beheertoegang is vereist om deelnemers te verwijderen.");
      return;
    }

    setBezig(true);
    setMelding("");
    try {
      await verwijderDeelnemer(eventId, beheerToken, deelnemerId);
      setMelding("Deelnemer verwijderd.");
      setVerversVersie((versie) => versie + 1);
    } catch (error) {
      console.error("De deelnemer kon niet uit Supabase worden verwijderd.", error);
      setMelding("De deelnemer kon niet worden verwijderd.");
    } finally {
      setBezig(false);
    }
  }

  async function lootjesTrekken() {
    if (!beheerToken && !persoonlijkeToken) {
      setMelding("Organisatortoegang is vereist om lootjes te trekken.");
      return;
    }

    setBezig(true);
    setMelding("");
    try {
      await trekLootjes(eventId, beheerToken, persoonlijkeToken);
      setMelding("De lootjes zijn getrokken.");
      setVerversVersie((versie) => versie + 1);
    } catch (error) {
      console.error("De lootjes konden niet in Supabase worden getrokken.", error);
      setMelding("De lootjes konden niet worden getrokken.");
    } finally {
      setBezig(false);
    }
  }

  async function koppelOrganisator(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!beheerToken || !organisatorDeelnemerId) {
      setMelding("Kies een deelnemer en gebruik de beheertoegang.");
      return;
    }

    setBezig(true);
    setMelding("");
    try {
      await stelEventOrganisatorIn(
        eventId,
        beheerToken,
        organisatorDeelnemerId
      );
      const opgehaaldEvent = await haalEventOp(
        eventId,
        beheerToken,
        persoonlijkeToken
      );
      if (!opgehaaldEvent) {
        throw new Error("Het event kon na het instellen niet worden teruggelezen.");
      }
      setEventData(opgehaaldEvent);
      setOrganisatorDeelnemerId("");
      setMelding("De organisator is aan deze deelnemer gekoppeld.");
    } catch (error) {
      console.error("De organisator kon niet worden ingesteld.", error);
      setMelding("De organisator kon niet worden ingesteld.");
    } finally {
      setBezig(false);
    }
  }

  async function wijzigReservering(itemId: string, gereserveerd: boolean) {
    if (!persoonlijkeToken) {
      setMelding("Open je persoonlijke link om een cadeau te reserveren.");
      return;
    }

    setBezig(true);
    setMelding("");
    try {
      await stelReserveringIn(itemId, gereserveerd, persoonlijkeToken);
      setMelding(
        gereserveerd
          ? "Cadeau gereserveerd."
          : "Reservering ongedaan gemaakt."
      );
      setVerversVersie((versie) => versie + 1);
    } catch (error) {
      console.error("De reservering kon niet worden bijgewerkt.", error);
      setMelding(
        "De reservering kon niet worden bijgewerkt. Ververs de pagina en probeer opnieuw."
      );
    } finally {
      setBezig(false);
    }
  }

  async function voegKindToe(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!persoonlijkeToken) {
      setMelding("Open je persoonlijke link om een kind toe te voegen.");
      return;
    }

    const nieuweKindNaam = kindNaam.trim();
    if (!nieuweKindNaam || nieuweKindNaam.length > 120) {
      setMelding("Vul een naam in van maximaal 120 tekens.");
      return;
    }

    setBezig(true);
    setMelding("");
    try {
      await maakKindAan(eventId, persoonlijkeToken, nieuweKindNaam);
      setKindNaam("");
      setMelding("Kinderverlanglijst toegevoegd.");
      setVerversVersie((versie) => versie + 1);
    } catch (error) {
      console.error("Het kind kon niet worden toegevoegd.", error);
      setMelding("Het kind kon niet worden toegevoegd. Probeer opnieuw.");
    } finally {
      setBezig(false);
    }
  }

  async function verwijderKindVanEvent(kindId: string) {
    if (!persoonlijkeToken) {
      return;
    }

    setBezig(true);
    setMelding("");
    try {
      await verwijderKind(kindId, persoonlijkeToken);
      setMelding("Kinderverlanglijst verwijderd.");
      setVerversVersie((versie) => versie + 1);
    } catch (error) {
      console.error("Het kind kon niet worden verwijderd.", error);
      setMelding("Het kind kon niet worden verwijderd.");
    } finally {
      setBezig(false);
    }
  }

  async function voegKinderItemToe(
    event: FormEvent<HTMLFormElement>,
    kindId: string
  ) {
    event.preventDefault();
    if (!persoonlijkeToken) {
      setMelding("Open je persoonlijke link om een item toe te voegen.");
      return;
    }

    const tekst = (nieuweKinderItems[kindId] ?? "").trim();
    if (!tekst || tekst.length > 300) {
      setMelding("Vul een item in van maximaal 300 tekens.");
      return;
    }

    setBezig(true);
    setMelding("");
    try {
      await voegKindItemToe(kindId, persoonlijkeToken, tekst);
      setNieuweKinderItems((huidig) => ({ ...huidig, [kindId]: "" }));
      setMelding("Item toegevoegd aan het kinderverlanglijstje.");
      setVerversVersie((versie) => versie + 1);
    } catch (error) {
      console.error("Het kinderwensitem kon niet worden toegevoegd.", error);
      setMelding("Het item kon niet worden toegevoegd. Probeer opnieuw.");
    } finally {
      setBezig(false);
    }
  }

  async function bewaarKinderItem(itemId: string) {
    if (!persoonlijkeToken) {
      return;
    }
    const tekst = bewerkKindItemTekst.trim();
    if (!tekst || tekst.length > 300) {
      setMelding("Vul een item in van maximaal 300 tekens.");
      return;
    }

    setBezig(true);
    setMelding("");
    try {
      await wijzigKindItem(itemId, persoonlijkeToken, tekst);
      setBewerkenKindItemId(null);
      setBewerkKindItemTekst("");
      setMelding("Item bijgewerkt.");
      setVerversVersie((versie) => versie + 1);
    } catch (error) {
      console.error("Het kinderwensitem kon niet worden aangepast.", error);
      setMelding("Het item kon niet worden aangepast.");
    } finally {
      setBezig(false);
    }
  }

  async function verwijderKinderItem(itemId: string) {
    if (!persoonlijkeToken) {
      return;
    }

    setBezig(true);
    setMelding("");
    try {
      await verwijderKindItem(itemId, persoonlijkeToken);
      setMelding("Item verwijderd.");
      setVerversVersie((versie) => versie + 1);
    } catch (error) {
      console.error("Het kinderwensitem kon niet worden verwijderd.", error);
      setMelding("Het item kon niet worden verwijderd.");
    } finally {
      setBezig(false);
    }
  }

  async function wijzigKinderReservering(
    itemId: string,
    gereserveerd: boolean
  ) {
    if (!persoonlijkeToken) {
      setMelding("Open je persoonlijke link om een cadeau te reserveren.");
      return;
    }

    setBezig(true);
    setMelding("");
    try {
      await stelKinderReserveringIn(itemId, gereserveerd, persoonlijkeToken);
      setMelding(
        gereserveerd
          ? "Cadeau gereserveerd."
          : "Reservering ongedaan gemaakt."
      );
      setVerversVersie((versie) => versie + 1);
    } catch (error) {
      console.error("De kinderreservering kon niet worden bijgewerkt.", error);
      setMelding("De reservering kon niet worden bijgewerkt.");
    } finally {
      setBezig(false);
    }
  }

  async function importeerDeelnemers() {
    if (!lokaleData) {
      return;
    }

    setBezig(true);
    setMelding("");
    let importVoltooid = false;
    try {
      const token = await importeerLokaalEvent(
        eventId,
        lokaleData.naam || eventNaamUitId(eventId),
        lokaleData.deelnemers
      );
      importVoltooid = true;
      setBeheerToken(token);
      try {
        window.localStorage.setItem(beheerTokenStorageKey(eventId), token);
      } catch (error) {
        console.error("De beheertoken kon niet lokaal worden bewaard.", error);
      }
      const opgehaaldEvent = await haalEventOp(
        eventId,
        token,
        persoonlijkeToken
      );
      if (!opgehaaldEvent) {
        throw new Error("Het geïmporteerde event kon niet worden teruggelezen.");
      }
      setEventData(opgehaaldEvent);
      setLokaleData(null);
      setStatus("klaar");
      setMelding("De lokale deelnemers zijn naar Supabase overgezet.");
    } catch (error) {
      console.error("De lokale deelnemers konden niet worden overgezet.", error);
      if (importVoltooid) {
        setStatus("fout");
        setMelding(
          "De deelnemers zijn overgezet, maar konden niet opnieuw worden geladen. Probeer het event opnieuw te laden."
        );
      } else {
        setMelding(
          "De lokale deelnemers konden niet worden overgezet. Controleer of dit event al in Supabase bestaat."
        );
      }
    } finally {
      setBezig(false);
    }
  }

  const eventNaam = eventData?.naam || eventNaamUitId(eventId);
  const eventDatum = formatteerEventDatum(eventData?.eventDatum ?? null);
  const eventLocatie = eventData?.locatie ?? null;
  const cadeauBudget = formatteerCadeauBudget(eventData?.cadeauBudget ?? null);
  const deelnemers = eventData?.deelnemers ?? [];

  return (
    <main className="min-h-screen w-full bg-transparent text-foreground">
      <div className="mx-auto w-full max-w-4xl p-3 sm:p-6">
        <header className="rounded-2xl border border-line bg-surface p-4 shadow-sm sm:p-6">
          <h1 className="break-words text-2xl font-bold sm:text-3xl">
            🎁 {eventNaam}
          </h1>
          <p className="mt-1 text-sm text-gray-600">Event Registratie</p>
        </header>

      {status === "laden" && (
        <p className="mt-6" role="status" aria-live="polite">
          Event laden...
        </p>
      )}

      {status === "fout" && (
        <div className="mt-6" role="alert">
          <p>Het event kon niet uit Supabase worden geladen.</p>
          <button
            type="button"
            onClick={() => {
              setStatus("laden");
              setVerversVersie((versie) => versie + 1);
            }}
            className="mt-3 min-h-11 rounded-xl border border-line bg-surface px-4 py-2 hover:bg-muted-surface"
          >
            Opnieuw proberen
          </button>
        </div>
      )}

      {status === "klaar" && eventData && (
        <>
          <section className="mt-4 rounded-2xl border border-line bg-surface p-4 shadow-sm sm:p-5">
            <h2 className="text-xl font-semibold">
              Hi {persoonlijkeNaam || "daar"}!
            </h2>
            {persoonlijkeNaamFout && (
              <p className="mt-2 text-sm text-red-700" role="status">
                Je naam kon niet worden opgehaald. De overige eventgegevens
                zijn wel geladen.
              </p>
            )}
          </section>

          {(eventDatum || eventLocatie || cadeauBudget) && (
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
              {eventDatum && (
                <div
                  role="group"
                  aria-label={`Eventdatum: ${eventDatum}`}
                  className="flex items-center gap-2 rounded-2xl border border-line bg-surface px-2 py-1.5 text-sm text-foreground"
                >
                  <span aria-hidden="true">🗓️</span>
                  <span className="min-w-0 flex-1 truncate leading-5" title={eventDatum}>
                    {eventDatum}
                  </span>
                </div>
              )}
              {eventLocatie && (
                <div
                  role="group"
                  aria-label={`Locatie: ${eventLocatie}`}
                  className="flex items-center gap-2 rounded-2xl border border-line bg-surface px-2 py-1.5 text-sm text-foreground"
                >
                  <span aria-hidden="true">📍</span>
                  <span className="min-w-0 flex-1 truncate leading-5" title={eventLocatie}>
                    {eventLocatie}
                  </span>
                </div>
              )}
              {cadeauBudget && (
                <div
                  role="group"
                  aria-label={`Cadeaubudget: ${cadeauBudget}`}
                  className="flex items-center gap-2 rounded-2xl border border-line bg-surface px-2 py-1.5 text-sm text-foreground"
                >
                  <span aria-hidden="true">🎁</span>
                  <span className="min-w-0 flex-1 truncate leading-5" title={cadeauBudget}>
                    {cadeauBudget}
                  </span>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {status === "niet-gevonden" && (
        <section className="mt-4 rounded-2xl border border-line bg-surface p-4 shadow-sm sm:p-6">
          <p>
            Dit event staat nog niet in Supabase. Open deze pagina op het
            apparaat waarop de deelnemers oorspronkelijk zijn opgeslagen om
            ze eenmalig over te zetten.
          </p>
          {lokaleData && (
            <button
              type="button"
              onClick={importeerDeelnemers}
              disabled={bezig}
              className="mt-4 min-h-12 w-full rounded-xl bg-accent px-4 py-3 font-semibold text-white hover:bg-accent-hover disabled:opacity-50 sm:w-fit"
            >
              {bezig ? "Deelnemers overzetten..." : "Zet lokale deelnemers over"}
            </button>
          )}
        </section>
      )}

      {status === "klaar" && eventData && (
        <>
          <section className="mt-3 rounded-2xl border border-line bg-surface p-4 shadow-sm sm:p-6">
            <h2 className="text-xl font-semibold">
              🍿 Deelnemers toevoegen
            </h2>
            {!eventData.reserveringenZichtbaar && (
              <p className="mt-3 rounded border border-amber-300 bg-amber-50 p-2.5 text-sm text-amber-950">
                Open je persoonlijke link om reserveringen te bekijken of te
                wijzigen en om kinderverlanglijstjes te beheren.
              </p>
            )}

            <form
              onSubmit={registreer}
              className="mt-3 flex max-w-md flex-col gap-2"
            >
              <input
                className="min-h-11 rounded-xl border border-line bg-white p-2.5 text-base focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                placeholder="Naam"
                aria-label="Naam"
                required
                value={naam}
                disabled={bezig || eventData.isGetrokken}
                onChange={(e) => setNaam(e.target.value)}
              />

              <input
                className="min-h-11 rounded-xl border border-line bg-white p-2.5 text-base focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                placeholder="E-mailadres"
                aria-label="E-mailadres"
                type="email"
                required
                value={email}
                disabled={bezig || eventData.isGetrokken}
                onChange={(e) => setEmail(e.target.value)}
              />

              <button
                type="submit"
                disabled={bezig || eventData.isGetrokken}
                className="min-h-11 w-full rounded-xl bg-accent px-5 py-2.5 font-semibold text-white hover:bg-accent-hover disabled:opacity-50 sm:w-fit"
              >
                OK
              </button>
              {eventData.isGetrokken && (
                <p className="text-gray-600">
                  De lootjes zijn getrokken; registreren is gesloten.
                </p>
              )}
            </form>

            {persoonlijkeToken && !eventData.isBeheerder && (
              <p className="mt-3 rounded border p-2.5 text-sm" role="status">
                Je persoonlijke link:{" "}
                <Link
                  href={`/event/${eventId}/${persoonlijkeToken}`}
                  className="break-all text-accent underline"
                >
                  Open jouw lootje
                </Link>
              </p>
            )}
          </section>

          <div className="mt-4 rounded-2xl border border-line bg-surface p-4 shadow-sm sm:p-6">
            <h2 className="text-xl font-bold">Deelnemers</h2>
            {deelnemers.length === 0 && (
              <p className="mt-1 text-sm text-gray-600">
                Er zijn nog geen deelnemers.
              </p>
            )}

            {deelnemers.map((deelnemer) => (
              <details
                key={deelnemer.id}
                className="mt-2 rounded-xl border border-line bg-muted-surface px-3 py-1.5 text-foreground"
              >
                <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold text-foreground sm:text-base">
                  {deelnemer.naam}
                </summary>
                <div className="border-t border-line pb-2 pt-2">
                  {eventData.isBeheerder && deelnemer.email && (
                    <div className="text-sm text-gray-500">{deelnemer.email}</div>
                  )}
                  <section className="mt-2">
                    <h3 className="text-sm font-semibold">Verlanglijstje</h3>
                    {deelnemer.verlanglijst.length === 0 ? (
                      <p className="mt-1 text-sm text-gray-600">
                        Nog geen items toegevoegd.
                      </p>
                    ) : (
                      <ul className="mt-1.5 space-y-1.5">
                        {deelnemer.verlanglijst.map((item) => (
                          <li
                            key={item.id}
                            className={`flex items-center justify-between gap-2 rounded border px-2 py-1.5 text-sm ${
                              item.gereserveerd === true
                                ? "border-gray-200 bg-gray-100 text-gray-500"
                                : "border-[#d7e5db] bg-wishlist-gift text-[#263a2d]"
                            }`}
                          >
                            <div className="min-w-0 flex-1 leading-5">
                              <span aria-hidden="true" className="mr-1">🎁</span>
                              <WishlistText text={item.tekst} />
                              {item.gereserveerd === true && (
                                <span className="ml-2 whitespace-nowrap font-semibold text-red-600">
                                  Gereserveerd
                                </span>
                              )}
                            </div>
                            {item.gereserveerd !== null && (
                              <button
                                type="button"
                                aria-label={
                                  item.gereserveerd
                                    ? "Maak reservering ongedaan"
                                    : "Reserveer cadeau"
                                }
                                disabled={bezig || !persoonlijkeToken}
                                onClick={() =>
                                  void wijzigReservering(
                                    item.id,
                                    item.gereserveerd !== true
                                  )
                                }
                                className={`min-h-6 shrink-0 whitespace-nowrap rounded-lg border border-line bg-white px-2 py-0.5 text-xs leading-4 disabled:opacity-50 ${
                                  item.gereserveerd
                                    ? "text-red-700"
                                    : "text-accent"
                                }`}
                              >
                                {item.gereserveerd
                                  ? "On-reserveer"
                                  : "Reserveer cadeau"}
                              </button>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                  {eventData.isBeheerder && beheerToken && (
                    <button
                      onClick={() => void verwijder(deelnemer.id)}
                      disabled={bezig}
                      className="mt-2 min-h-11 rounded px-2 text-sm text-red-600 disabled:opacity-50"
                      type="button"
                    >
                      Verwijder deelnemer
                    </button>
                  )}
                </div>
              </details>
            ))}
          </div>

          <section className="mt-4 rounded-2xl border border-line bg-surface p-4 shadow-sm sm:p-6">
            <h2 className="text-xl font-bold">Kinderverlanglijstjes</h2>
            <p className="mt-1 text-sm text-gray-600">
              Alle deelnemers kunnen kinderen en wensen toevoegen. Alleen de
              maker kan een item aanpassen of verwijderen.
            </p>

            <form
              onSubmit={voegKindToe}
              className="mt-3 flex max-w-md flex-col gap-2 sm:flex-row"
            >
              <input
                className="min-h-11 min-w-0 flex-1 rounded-xl border border-line bg-white p-2.5 text-base focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                placeholder="Naam van het kind"
                aria-label="Naam van het kind"
                maxLength={120}
                required
                value={kindNaam}
                disabled={bezig || !persoonlijkeToken}
                onChange={(event) => setKindNaam(event.target.value)}
              />
              <button
                type="submit"
                disabled={bezig || !persoonlijkeToken}
                className="min-h-11 rounded-xl bg-accent px-4 py-2.5 font-semibold text-white hover:bg-accent-hover disabled:opacity-50"
              >
                Kind toevoegen
              </button>
            </form>

            {eventData.kinderen.length === 0 ? (
              <p className="mt-3 text-sm text-gray-600">
                Er zijn nog geen kinderen toegevoegd.
              </p>
            ) : (
              <div className="mt-3 space-y-3">
                {eventData.kinderen.map((kind) => (
                  <details
                    key={kind.id}
                    className="rounded-xl border border-line bg-muted-surface px-3 py-1.5 text-foreground"
                  >
                    <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold text-foreground sm:text-base">
                      {kind.naam}
                    </summary>
                    <div className="border-t border-line pb-2 pt-2">
                      {kind.magBeheren && (
                        <button
                          type="button"
                          disabled={bezig}
                          onClick={() => void verwijderKindVanEvent(kind.id)}
                          className="min-h-11 self-start rounded px-3 text-red-700 disabled:opacity-50 sm:self-auto"
                        >
                          Verwijder kind
                        </button>
                      )}

                    <form
                      onSubmit={(event) =>
                        void voegKinderItemToe(event, kind.id)
                      }
                      className="mt-3 flex flex-col gap-2 sm:flex-row"
                    >
                      <input
                        className="min-h-11 min-w-0 flex-1 rounded-xl border border-line bg-white p-2 text-base focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                        placeholder="Nieuw cadeau-idee"
                        aria-label={`Nieuw item voor ${kind.naam}`}
                        maxLength={300}
                        value={nieuweKinderItems[kind.id] ?? ""}
                        disabled={bezig || !persoonlijkeToken}
                        onChange={(event) =>
                          setNieuweKinderItems((huidig) => ({
                            ...huidig,
                            [kind.id]: event.target.value,
                          }))
                        }
                      />
                      <button
                        type="submit"
                        disabled={
                          bezig ||
                          !persoonlijkeToken ||
                          !(nieuweKinderItems[kind.id] ?? "").trim()
                        }
                        className="min-h-11 rounded-xl bg-accent px-4 font-semibold text-white hover:bg-accent-hover disabled:opacity-50"
                      >
                        Item toevoegen
                      </button>
                    </form>

                    {kind.verlanglijst.length === 0 ? (
                      <p className="mt-3 text-sm text-gray-600">
                        Nog geen items toegevoegd.
                      </p>
                    ) : (
                      <ul className="mt-2 space-y-1.5">
                        {kind.verlanglijst.map((item) => {
                          const isGereserveerd = item.gereserveerd === true;
                          return (
                            <li
                              key={item.id}
                              className={`flex items-center justify-between gap-2 rounded border px-2 py-1.5 text-sm ${
                                isGereserveerd
                                  ? "border-gray-200 bg-gray-100 text-gray-500"
                                  : "border-[#d7e5db] bg-wishlist-gift text-[#263a2d]"
                              }`}
                            >
                              <div className="min-w-0 flex-1 leading-5">
                                <span aria-hidden="true" className="mr-1">🎁</span>
                                {bewerkenKindItemId === item.id ? (
                                  <form
                                    className="flex flex-col gap-2"
                                    onSubmit={(event) => {
                                      event.preventDefault();
                                      void bewaarKinderItem(item.id);
                                    }}
                                  >
                                    <input
                                      autoFocus
                                      className="min-h-11 rounded-xl border border-line bg-white p-2 text-base text-gray-900 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                                      aria-label="Kinderwensitem aanpassen"
                                      maxLength={300}
                                      value={bewerkKindItemTekst}
                                      disabled={bezig}
                                      onChange={(event) =>
                                        setBewerkKindItemTekst(
                                          event.target.value
                                        )
                                      }
                                    />
                                    <div className="flex flex-wrap gap-2">
                                      <button
                                        type="submit"
                                        disabled={bezig}
                                        className="min-h-11 rounded-xl border border-line bg-white px-3 text-accent disabled:opacity-40"
                                      >
                                        Opslaan
                                      </button>
                                      <button
                                        type="button"
                                        disabled={bezig}
                                        onClick={() => {
                                          setBewerkenKindItemId(null);
                                          setBewerkKindItemTekst("");
                                        }}
                                        className="min-h-11 rounded border bg-white px-3 text-gray-700 disabled:opacity-40"
                                      >
                                        Annuleren
                                      </button>
                                    </div>
                                  </form>
                                ) : (
                                  <WishlistText text={item.tekst} />
                                )}
                                {isGereserveerd && (
                                  <span className="ml-2 whitespace-nowrap font-semibold text-red-600">
                                    Gereserveerd
                                  </span>
                                )}
                              </div>

                              <div className="flex shrink-0 flex-wrap items-center justify-end gap-1">
                                {bewerkenKindItemId !== item.id &&
                                  item.magBewerken && (
                                    <button
                                      type="button"
                                      disabled={bezig}
                                      onClick={() => {
                                        setBewerkenKindItemId(item.id);
                                        setBewerkKindItemTekst(item.tekst);
                                      }}
                                      className="min-h-8 rounded-lg border border-line bg-white px-2 text-xs text-accent disabled:opacity-40"
                                    >
                                      Aanpassen
                                    </button>
                                  )}
                                {item.magVerwijderen && (
                                  <button
                                    type="button"
                                    disabled={bezig}
                                    onClick={() =>
                                      void verwijderKinderItem(item.id)
                                    }
                                    className="min-h-8 rounded-lg border border-line bg-white px-2 text-xs text-red-700 disabled:opacity-40"
                                  >
                                    Verwijder
                                  </button>
                                )}
                                {item.gereserveerd !== null && (
                                  <button
                                    type="button"
                                    aria-label={
                                      isGereserveerd
                                        ? "Maak reservering ongedaan"
                                        : "Reserveer cadeau"
                                    }
                                    disabled={bezig || !persoonlijkeToken}
                                    onClick={() =>
                                      void wijzigKinderReservering(
                                        item.id,
                                        !isGereserveerd
                                      )
                                    }
                                    className={`min-h-6 whitespace-nowrap rounded-lg border border-line bg-white px-2 py-0.5 text-xs leading-4 disabled:opacity-50 ${
                                      isGereserveerd
                                        ? "text-red-700"
                                        : "text-accent"
                                    }`}
                                  >
                                    {isGereserveerd
                                      ? "On-reserveer"
                                      : "Reserveer cadeau"}
                                  </button>
                                )}
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                    </div>
                  </details>
                ))}
              </div>
            )}
          </section>

          <EventChat
            eventSlug={eventId}
            eventNaam={eventNaam}
            persoonlijkeToken={persoonlijkeToken}
          />

          <EventFood
            eventSlug={eventId}
            eventNaam={eventNaam}
            persoonlijkeToken={persoonlijkeToken}
          />

          {eventData.isBeheerder && (
            <section className="mt-4 rounded-2xl border border-line bg-surface p-4 shadow-sm sm:p-6">
              <h2 className="text-xl font-bold">Lootjes trekken</h2>
                {!eventData.organisatorIngesteld && beheerToken && (
                  <form
                    onSubmit={koppelOrganisator}
                    className="mt-3 rounded-xl border border-line bg-muted-surface p-3"
                  >
                    <label
                      htmlFor="event-organisator"
                      className="block text-sm font-semibold"
                    >
                      Koppel de organisator aan een deelnemer
                    </label>
                    <p className="mt-1 text-sm text-gray-600">
                      Zo krijgt alleen de organisator extra toegang via de
                      persoonlijke eventlink.
                    </p>
                    <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                      <select
                        id="event-organisator"
                        required
                        value={organisatorDeelnemerId}
                        onChange={(e) =>
                          setOrganisatorDeelnemerId(e.target.value)
                        }
                        disabled={bezig || deelnemers.length === 0}
                        className="min-h-11 min-w-0 flex-1 rounded-xl border border-line bg-white px-3 py-2"
                      >
                        <option value="">Kies de organisator</option>
                        {deelnemers.map((deelnemer) => (
                          <option key={deelnemer.id} value={deelnemer.id}>
                            {deelnemer.naam}
                          </option>
                        ))}
                      </select>
                      <button
                        type="submit"
                        disabled={bezig || !organisatorDeelnemerId}
                        className="min-h-11 rounded-xl bg-accent px-4 py-2.5 font-semibold text-white hover:bg-accent-hover disabled:opacity-50"
                      >
                        Organisator instellen
                      </button>
                    </div>
                  </form>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (eventData.isGetrokken) {
                      setBevestigOpnieuwTrekken(true);
                    } else {
                      void lootjesTrekken();
                    }
                  }}
                  disabled={bezig || deelnemers.length < 2}
                  className="mt-3 min-h-11 w-full rounded-xl bg-accent px-4 py-2.5 text-white hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50 sm:w-fit"
                >
                  {eventData.isGetrokken ? "Trek lootjes opnieuw" : "Trek lootjes"}
                </button>

                {deelnemers.length < 2 && (
                  <p className="mt-2 text-gray-600">
                    Voeg minimaal twee deelnemers toe om lootjes te trekken.
                  </p>
                )}

                {eventData.isGetrokken && (
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full table-fixed border-collapse text-left">
                      <thead>
                        <tr>
                          <th scope="col" className="w-2/5 border border-line bg-muted-surface p-2">
                            Deelnemer
                          </th>
                          <th scope="col" className="w-3/5 border border-line bg-muted-surface p-2">
                            Unieke persoonlijke link
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {deelnemers.map((deelnemer) => (
                          <tr key={deelnemer.id}>
                            <td className="border border-line p-2">
                              <div>{deelnemer.naam}</div>
                              {deelnemer.email && (
                                <div className="text-sm text-gray-500">
                                  {deelnemer.email}
                                </div>
                              )}
                            </td>
                            <td className="break-words border border-line p-2">
                              {deelnemer.token && (
                                <Link
                                  href={`/event/${eventId}/${deelnemer.token}`}
                                  aria-label={`Open de persoonlijke uitslag van ${deelnemer.naam}`}
                                  className="inline-flex min-h-11 max-w-full items-center break-all py-2 text-accent underline"
                                >
                                  /event/{eventId}/{deelnemer.token}
                                </Link>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {eventData.isGetrokken && (
                  <div className="mt-5">
                    <h3 className="text-lg font-semibold">
                      Deelbare links naar de centrale eventpagina
                    </h3>
                    <p className="mt-1 text-sm text-gray-600">
                      Deze link opent de centrale eventpagina met de persoonlijke
                      toegang van de deelnemer.
                    </p>
                    <div className="mt-3 overflow-x-auto">
                      <table className="w-full table-fixed border-collapse text-left">
                        <thead>
                          <tr>
                            <th
                              scope="col"
                              className="w-2/5 border border-line bg-muted-surface p-2"
                            >
                              Deelnemer
                            </th>
                            <th
                              scope="col"
                              className="w-3/5 border border-line bg-muted-surface p-2"
                            >
                              Centrale eventpagina met persoonlijke toegang
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {deelnemers.map((deelnemer) => {
                            const pad = deelnemer.token
                              ? `/event/${eventId}?persoonlijk=${encodeURIComponent(deelnemer.token)}`
                              : null;

                            return (
                              <tr key={deelnemer.id}>
                                <td className="border border-line p-2">
                                  <div>{deelnemer.naam}</div>
                                  {deelnemer.email && (
                                    <div className="text-sm text-gray-500">
                                      {deelnemer.email}
                                    </div>
                                  )}
                                </td>
                                <td className="break-words border border-line p-2">
                                  {pad && (
                                    <Link
                                      href={pad}
                                      aria-label={`Deelbare centrale eventpagina voor ${deelnemer.naam}`}
                                      className="inline-flex min-h-11 max-w-full items-center break-all py-2 text-accent underline"
                                    >
                                      {appOrigin}
                                      {pad}
                                    </Link>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
            </section>
          )}
        </>
      )}

      <p className="mt-4" role="status" aria-live="polite">
        {melding}
      </p>
      {bevestigOpnieuwTrekken && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="opnieuw-trekken-titel"
            aria-describedby="opnieuw-trekken-beschrijving"
            className="w-full max-w-lg rounded-2xl border border-line bg-white p-5 shadow-[0_8px_30px_rgba(26,35,50,0.15)] sm:p-6"
          >
            <h2
              id="opnieuw-trekken-titel"
              className="text-xl font-bold text-foreground"
            >
              Lootjes opnieuw trekken?
            </h2>
            <p
              id="opnieuw-trekken-beschrijving"
              className="mt-3 text-sm leading-6 text-gray-700"
            >
              Weet je zeker dat je de lootjes opnieuw wilt laten trekken?
              Hierdoor trekt iedereen weer een nieuw lootje.
            </p>
            <div className="mt-5 flex flex-col-reverse justify-end gap-2 sm:flex-row">
              <button
                type="button"
                ref={annuleerOpnieuwTrekkenRef}
                onClick={() => setBevestigOpnieuwTrekken(false)}
                className="min-h-11 rounded-xl bg-[#B83B26] px-4 py-2.5 font-semibold text-white hover:bg-[#9E2A2B]"
              >
                Nee, annuleren
              </button>
              <button
                type="button"
                disabled={bezig}
                onClick={() => {
                  setBevestigOpnieuwTrekken(false);
                  void lootjesTrekken();
                }}
                className="min-h-11 rounded-xl border border-gray-200 bg-gray-100 px-4 py-2.5 font-semibold text-gray-800 hover:bg-gray-200 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Ja, lootjes opnieuw trekken
              </button>
            </div>
          </div>
        </div>
      )}
      </div>
    </main>
  );
}
