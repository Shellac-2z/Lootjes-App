"use client";

import Link from "next/link";
import {
  eventNaamUitId,
  leesEventData,
  useRuweEventData,
} from "../../event-data";

type PersoonlijkeUitslag =
  | { status: "niet-beschikbaar" }
  | { status: "nog-niet-getrokken"; naam: string }
  | { status: "klaar"; naam: string; getrokkenNaam: string }
  | { status: "fout" };

export default function PersoonlijkeUitslagClient({
  eventId,
  token,
}: {
  eventId: string;
  token: string;
}) {
  const ruweData = useRuweEventData(eventId);

  let eventNaam = eventNaamUitId(eventId);
  let uitslag: PersoonlijkeUitslag;
  try {
    const data = leesEventData(ruweData);
    eventNaam = data.naam || eventNaam;
    const deelnemer = data.deelnemers.find(
      (persoon) => persoon.token === token
    );

    if (!deelnemer) {
      uitslag = { status: "niet-beschikbaar" };
    } else {
      const trekking = data.trekking.find(
        (loting) => loting.deelnemerId === deelnemer.id
      );
      const getrokkenPersoon = data.deelnemers.find(
        (persoon) => persoon.id === trekking?.getrokkenId
      );

      uitslag = getrokkenPersoon
        ? {
            status: "klaar",
            naam: deelnemer.naam,
            getrokkenNaam: getrokkenPersoon.naam,
          }
        : { status: "nog-niet-getrokken", naam: deelnemer.naam };
    }
  } catch {
    uitslag = { status: "fout" };
  }

  return (
    <main className="mx-auto w-full max-w-3xl p-4 sm:p-8">
      <h1 className="text-3xl font-bold sm:text-4xl">Jouw lootje</h1>
      <p className="mt-1 text-gray-600">Event: {eventNaam}</p>
      {uitslag.status === "niet-beschikbaar" && (
        <p className="mt-4" role="alert">
          Deze persoonlijke link is niet beschikbaar in deze browser.
        </p>
      )}
      {uitslag.status === "nog-niet-getrokken" && (
        <p className="mt-4">
          Hoi {uitslag.naam}, de lootjes zijn nog niet getrokken.
        </p>
      )}
      {uitslag.status === "klaar" && (
        <p className="mt-4 text-lg sm:text-xl">
          Hoi {uitslag.naam}, jij hebt getrokken:{" "}
          <strong>{uitslag.getrokkenNaam}</strong>
        </p>
      )}
      {uitslag.status === "fout" && (
        <p className="mt-4" role="alert">
          De uitslag kon niet uit deze browser worden geladen.
        </p>
      )}
      <Link
        href={`/event/${eventId}`}
        className="mt-6 inline-flex min-h-11 items-center py-2 text-blue-700 underline"
      >
        Terug naar het event
      </Link>
    </main>
  );
}
