"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  beheerTokenStorageKey,
  eventNaamUitId,
  eventStorageKey,
  haalEventOp,
  importeerLokaalEvent,
  isUuid,
  leesLokaalEventData,
  registreerDeelnemer,
  stelReserveringIn,
  trekLootjes,
  verwijderDeelnemer,
  type EventData,
  type LokaalEventData,
} from "../event-data";

type LaadStatus = "laden" | "klaar" | "niet-gevonden" | "fout";

export default function EventClient({ eventId }: { eventId: string }) {
  const [eventData, setEventData] = useState<EventData | null>(null);
  const [lokaleData, setLokaleData] = useState<LokaalEventData | null>(null);
  const [status, setStatus] = useState<LaadStatus>("laden");
  const [beheerToken, setBeheerToken] = useState<string | null>(null);
  const [naam, setNaam] = useState("");
  const [email, setEmail] = useState("");
  const [melding, setMelding] = useState("");
  const [persoonlijkeToken, setPersoonlijkeToken] = useState<string | null>(null);
  const [bezig, setBezig] = useState(false);
  const [verversVersie, setVerversVersie] = useState(0);

  const laadEvent = useCallback(async (isActief: () => boolean) => {
    await Promise.resolve();
    try {
      const url = new URL(window.location.href);
      const tokenUitUrl = url.searchParams.get("beheer");
      const persoonlijkeTokenUitUrl = url.searchParams.get("persoonlijk");
      const geldigePersoonlijkeToken = isUuid(persoonlijkeTokenUitUrl)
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
      } else {
        const opgeslagenToken = window.localStorage.getItem(
          beheerTokenStorageKey(eventId)
        );
        huidigeBeheerToken = isUuid(opgeslagenToken) ? opgeslagenToken : null;
      }

      if (
        url.searchParams.has("beheer") ||
        url.searchParams.has("persoonlijk")
      ) {
        url.searchParams.delete("beheer");
        url.searchParams.delete("persoonlijk");
        window.history.replaceState(
          null,
          "",
          `${url.pathname}${url.search}${url.hash}`
        );
      }

      const opgehaaldEvent = await haalEventOp(eventId, huidigeBeheerToken);
      if (!isActief()) {
        return;
      }

      setBeheerToken(huidigeBeheerToken);
      if (geldigePersoonlijkeToken) {
        setPersoonlijkeToken(geldigePersoonlijkeToken);
      }
      if (opgehaaldEvent) {
        setEventData(opgehaaldEvent);
        setLokaleData(null);
        setStatus("klaar");
        return;
      }

      setEventData(null);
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
      setStatus("fout");
    }
  }, [eventId]);

  useEffect(() => {
    let actief = true;
    void Promise.resolve().then(() => laadEvent(() => actief));
    return () => {
      actief = false;
    };
  }, [laadEvent, verversVersie]);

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
    try {
      const token = await registreerDeelnemer(
        eventId,
        nieuweNaam,
        nieuwEmail
      );
      setPersoonlijkeToken(token);
      setNaam("");
      setEmail("");
      setMelding("Deelnemer opgeslagen in Supabase.");
      setVerversVersie((versie) => versie + 1);
    } catch (error) {
      console.error("De deelnemer kon niet in Supabase worden opgeslagen.", error);
      setMelding(
        "De deelnemer kon niet worden opgeslagen. Controleer je verbinding en probeer opnieuw."
      );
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
    if (!beheerToken) {
      setMelding("Beheertoegang is vereist om lootjes te trekken.");
      return;
    }

    setBezig(true);
    setMelding("");
    try {
      await trekLootjes(eventId, beheerToken);
      setMelding("De lootjes zijn getrokken.");
      setVerversVersie((versie) => versie + 1);
    } catch (error) {
      console.error("De lootjes konden niet in Supabase worden getrokken.", error);
      setMelding("De lootjes konden niet worden getrokken.");
    } finally {
      setBezig(false);
    }
  }

  async function wijzigReservering(itemId: string, gereserveerd: boolean) {
    setBezig(true);
    setMelding("");
    try {
      await stelReserveringIn(itemId, gereserveerd);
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
      const opgehaaldEvent = await haalEventOp(eventId, token);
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

  async function kopieerBeheerlink() {
    if (!beheerToken) {
      return;
    }

    try {
      const link = new URL(`/event/${eventId}`, window.location.origin);
      link.searchParams.set("beheer", beheerToken);
      await navigator.clipboard.writeText(link.toString());
      setMelding("Beheerlink gekopieerd. Deel deze alleen met organisatoren.");
    } catch (error) {
      console.error("De beheerlink kon niet worden gekopieerd.", error);
      setMelding("De beheerlink kon niet worden gekopieerd.");
    }
  }

  const eventNaam = eventData?.naam || eventNaamUitId(eventId);
  const deelnemers = eventData?.deelnemers ?? [];

  return (
    <main className="mx-auto w-full max-w-4xl p-4 sm:p-8">
      <h1 className="break-words text-3xl font-bold sm:text-4xl">
        🎁 {eventNaam}
      </h1>
      <p className="mt-1 text-gray-600">Event Registratie</p>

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
            className="mt-3 min-h-11 rounded border px-4 py-2"
          >
            Opnieuw proberen
          </button>
        </div>
      )}

      {status === "klaar" && (
        <button
          type="button"
          onClick={() => {
            setStatus("laden");
            setVerversVersie((versie) => versie + 1);
          }}
          className="mt-4 min-h-11 rounded border px-4 py-2"
        >
          Ververs deelnemers
        </button>
      )}

      {status === "niet-gevonden" && (
        <section className="mt-6 rounded border p-4">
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
              className="mt-4 min-h-12 w-full rounded bg-blue-600 px-4 py-3 font-semibold text-white disabled:opacity-50 sm:w-fit"
            >
              {bezig ? "Deelnemers overzetten..." : "Zet lokale deelnemers over"}
            </button>
          )}
        </section>
      )}

      {status === "klaar" && eventData && (
        <>
          {eventData.isBeheerder && (
            <button
              type="button"
              onClick={kopieerBeheerlink}
              className="mt-4 min-h-11 rounded border px-4 py-2 text-sm"
            >
              Kopieer beheerlink voor een ander apparaat
            </button>
          )}

          <form
            onSubmit={registreer}
            className="mt-6 flex max-w-md flex-col gap-3"
          >
            <input
              className="min-h-12 rounded border p-3 text-base"
              placeholder="Naam"
              aria-label="Naam"
              required
              value={naam}
              disabled={bezig || eventData.isGetrokken}
              onChange={(e) => setNaam(e.target.value)}
            />

            <input
              className="min-h-12 rounded border p-3 text-base"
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
              className="min-h-12 w-full rounded bg-green-600 px-6 py-3 font-semibold text-white disabled:opacity-50 sm:w-fit"
            >
              OK
            </button>
            {eventData.isGetrokken && (
              <p className="text-gray-600">
                De lootjes zijn getrokken; registreren is gesloten.
              </p>
            )}
          </form>

          {persoonlijkeToken && (
            <p className="mt-4 rounded border p-3" role="status">
              Je persoonlijke link:{" "}
              <Link
                href={`/event/${eventId}/${persoonlijkeToken}`}
                className="break-all text-blue-700 underline"
              >
                Open jouw lootje
              </Link>
            </p>
          )}

          <div className="mt-8">
            <h2 className="text-2xl font-bold">Deelnemers</h2>
            {deelnemers.length === 0 && (
              <p className="mt-2 text-gray-600">Er zijn nog geen deelnemers.</p>
            )}

            {deelnemers.map((deelnemer) => (
              <div
                key={deelnemer.id}
                className="mt-2 flex flex-col gap-3 rounded border p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 flex-1">
                  <div>{deelnemer.naam}</div>
                  {eventData.isBeheerder && deelnemer.email && (
                    <div className="text-gray-500">{deelnemer.email}</div>
                  )}
                  <section className="mt-3">
                    <h3 className="font-semibold">Verlanglijstje</h3>
                    {deelnemer.verlanglijst.length === 0 ? (
                      <p className="mt-1 text-sm text-gray-600">
                        Nog geen items toegevoegd.
                      </p>
                    ) : (
                      <ul className="mt-2 space-y-2">
                        {deelnemer.verlanglijst.map((item) => (
                          <li
                            key={item.id}
                            className={`flex flex-col gap-2 rounded border p-3 sm:flex-row sm:items-center sm:justify-between ${
                              item.gereserveerd
                                ? "bg-gray-100 text-gray-500"
                                : "bg-[#FF6200] text-white"
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="break-words">{item.tekst}</p>
                              {item.gereserveerd && (
                                <p className="mt-1 font-semibold text-red-600">
                                  Gereserveerd
                                </p>
                              )}
                            </div>
                            <button
                              type="button"
                              disabled={bezig}
                              onClick={() =>
                                void wijzigReservering(
                                  item.id,
                                  !item.gereserveerd
                                )
                              }
                              className={`min-h-11 self-start rounded border px-3 text-sm disabled:opacity-50 sm:self-auto ${
                                item.gereserveerd
                                  ? "bg-white text-red-700"
                                  : "bg-white text-blue-700"
                              }`}
                            >
                              {item.gereserveerd
                                ? "Maak reservering ongedaan"
                                : "Reserveer cadeau"}
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                </div>

                {eventData.isBeheerder && (
                  <button
                    onClick={() => void verwijder(deelnemer.id)}
                    disabled={bezig}
                    className="min-h-11 self-start rounded px-3 text-red-600 disabled:opacity-50 sm:self-auto"
                    type="button"
                  >
                    Verwijder
                  </button>
                )}
              </div>
            ))}
          </div>

          <section className="mt-8">
            <h2 className="text-2xl font-bold">Lootjes trekken</h2>
            {eventData.isBeheerder ? (
              <>
                <button
                  type="button"
                  onClick={() => void lootjesTrekken()}
                  disabled={bezig || deelnemers.length < 2}
                  className="mt-3 min-h-12 w-full rounded bg-blue-600 px-4 py-3 text-white disabled:cursor-not-allowed disabled:opacity-50 sm:w-fit"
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
                          <th scope="col" className="w-2/5 border p-2">
                            Deelnemer
                          </th>
                          <th scope="col" className="w-3/5 border p-2">
                            Unieke persoonlijke link
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {deelnemers.map((deelnemer) => (
                          <tr key={deelnemer.id}>
                            <td className="border p-2">
                              <div>{deelnemer.naam}</div>
                              {deelnemer.email && (
                                <div className="text-sm text-gray-500">
                                  {deelnemer.email}
                                </div>
                              )}
                            </td>
                            <td className="break-words border p-2">
                              {deelnemer.token && (
                                <Link
                                  href={`/event/${eventId}/${deelnemer.token}`}
                                  aria-label={`Open de persoonlijke uitslag van ${deelnemer.naam}`}
                                  className="inline-flex min-h-11 max-w-full items-center break-all py-2 text-blue-700 underline"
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
              </>
            ) : (
              <p className="mt-2 text-gray-600">
                {eventData.isGetrokken
                  ? "De lootjes zijn getrokken. Open je persoonlijke link om jouw uitslag te zien."
                  : "De organisator trekt de lootjes zodra iedereen is geregistreerd."}
              </p>
            )}
          </section>
        </>
      )}

      <p className="mt-4" role="status" aria-live="polite">
        {melding}
      </p>
    </main>
  );
}
