"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import {
  bewaarEventData,
  eventNaamUitId,
  leesEventData,
  maakDeelnemer,
  maakTrekking,
  useRuweEventData,
  type EventData,
} from "../event-data";

export default function EventClient({ eventId }: { eventId: string }) {
  const ruweData = useRuweEventData(eventId);
  const [naam, setNaam] = useState("");
  const [email, setEmail] = useState("");
  const [melding, setMelding] = useState("");

  let eventData: EventData;
  try {
    eventData = leesEventData(ruweData);
  } catch {
    return (
      <main className="p-8">
        <h1 className="text-3xl font-bold">🎁 {eventNaamUitId(eventId)}</h1>
        <p className="mt-4" role="alert">
          De deelnemers konden niet uit deze browser worden geladen.
        </p>
      </main>
    );
  }

  const eventNaam = eventData.naam || eventNaamUitId(eventId);

  function registreer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const nieuweNaam = naam.trim();
    const nieuwEmail = email.trim();

    if (!nieuweNaam || !nieuwEmail) {
      setMelding("Vul een naam en e-mailadres in.");
      return;
    }

    try {
      bewaarEventData(eventId, {
        ...eventData,
        deelnemers: [
          ...eventData.deelnemers,
          maakDeelnemer(nieuweNaam, nieuwEmail),
        ],
        trekking: [],
      });
      setNaam("");
      setEmail("");
      setMelding("Deelnemer toegevoegd.");
    } catch {
      setMelding("De deelnemer kon niet in deze browser worden opgeslagen.");
    }
  }

  function trekLootjes() {
    try {
      bewaarEventData(eventId, {
        ...eventData,
        trekking: maakTrekking(eventData.deelnemers),
      });
      setMelding("");
    } catch {
      setMelding("De trekking kon niet in deze browser worden opgeslagen.");
    }
  }

  function verwijder(deelnemerId: string) {
    try {
      bewaarEventData(eventId, {
        ...eventData,
        deelnemers: eventData.deelnemers.filter(
          (deelnemer) => deelnemer.id !== deelnemerId
        ),
        trekking: [],
      });
    } catch {
      setMelding("De deelnemer kon niet uit deze browser worden verwijderd.");
    }
  }

  return (
    <main className="mx-auto w-full max-w-4xl p-4 sm:p-8">
      <h1 className="break-words text-3xl font-bold sm:text-4xl">🎁 {eventNaam}</h1>
      <p className="mt-1 text-gray-600">Event Registratie</p>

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
          onChange={(e) => setNaam(e.target.value)}
        />

        <input
          className="min-h-12 rounded border p-3 text-base"
          placeholder="E-mailadres"
          aria-label="E-mailadres"
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />

        <button
          type="submit"
          className="min-h-12 w-full rounded bg-green-600 px-6 py-3 font-semibold text-white sm:w-fit"
        >
          OK
        </button>
        <p role="status" aria-live="polite">{melding}</p>
      </form>

      <div className="mt-8">
        <h2 className="text-2xl font-bold">Deelnemers</h2>

        {eventData.deelnemers.map((deelnemer) => (
          <div
            key={deelnemer.id}
            className="mt-2 flex flex-col gap-3 rounded border p-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <div>
              <div>{deelnemer.naam}</div>
              <div className="text-gray-500">{deelnemer.email}</div>
            </div>

            <button
              onClick={() => verwijder(deelnemer.id)}
              className="min-h-11 self-start rounded px-3 text-red-600 sm:self-auto"
              type="button"
            >
              Verwijder
            </button>
          </div>
        ))}
      </div>

      <section className="mt-8">
        <h2 className="text-2xl font-bold">Lootjes trekken</h2>
        <button
          type="button"
          onClick={trekLootjes}
          disabled={eventData.deelnemers.length < 2}
          className="mt-3 min-h-12 w-full rounded bg-blue-600 px-4 py-3 text-white disabled:cursor-not-allowed disabled:opacity-50 sm:w-fit"
        >
          Trek lootjes
        </button>

        {eventData.deelnemers.length < 2 && (
          <p className="mt-2 text-gray-600">
            Voeg minimaal twee deelnemers toe om lootjes te trekken.
          </p>
        )}

        {eventData.trekking.length > 0 && (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full table-fixed border-collapse text-left">
              <thead>
                <tr>
                  <th scope="col" className="w-2/5 border p-2">Deelnemer</th>
                  <th scope="col" className="w-3/5 border p-2">Uniek adres</th>
                </tr>
              </thead>
              <tbody>
                {eventData.deelnemers.map((deelnemer) => (
                  <tr key={deelnemer.id}>
                    <td className="border p-2">
                      <div>{deelnemer.naam}</div>
                      <div className="text-sm text-gray-500">{deelnemer.email}</div>
                    </td>
                    <td className="break-words border p-2">
                      <Link
                        href={`/event/${eventId}/${deelnemer.token}`}
                        aria-label={`Open de persoonlijke uitslag van ${deelnemer.naam}`}
                        className="inline-flex min-h-11 max-w-full items-center break-all py-2 text-blue-700 underline"
                      >
                        /event/{eventId}/{deelnemer.token}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <button
        type="button"
        className="mt-8 min-h-12 w-full rounded bg-blue-600 px-4 py-3 text-white sm:w-fit"
      >
        Verstuur emails
      </button>
    </main>
  );
}
