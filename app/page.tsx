"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { bewaarEventData } from "./event/event-data";

export default function Home() {
  const [eventNaam, setEventNaam] = useState("");
  const [melding, setMelding] = useState("");
  const router = useRouter();

  function maakEvent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nieuweEventNaam = eventNaam.trim();
    if (!nieuweEventNaam) {
      setMelding("Voer een naam in.");
      return;
    }

    const uniekeCode =
      Math.random().toString(36).substring(2, 8);

    const slug =
      nieuweEventNaam
        .toLowerCase()
        .replaceAll(" ", "-");

    const eventId = `${slug}-${uniekeCode}`;

    try {
      bewaarEventData(eventId, {
        naam: nieuweEventNaam,
        deelnemers: [],
        trekking: [],
      });
      router.push(`/event/${eventId}`);
    } catch {
      setMelding("Het event kon niet in deze browser worden opgeslagen.");
    }
  }

  return (
    <main className="mx-auto w-full max-w-3xl p-4 sm:p-8">
      <h1 className="text-3xl font-bold leading-tight sm:text-4xl">
        🎁 Welkom bij Lootjes App
      </h1>

      <form
        onSubmit={maakEvent}
        className="mt-8 flex max-w-xl flex-col gap-3 sm:flex-row"
      >
        <input
          className="min-h-12 w-full min-w-0 rounded border p-3 text-base"
          placeholder="Bijv. Kerst 2026"
          aria-label="Naam van het event"
          required
          value={eventNaam}
          onChange={(e) =>
            setEventNaam(e.target.value)
          }
        />

        <button
          type="submit"
          className="min-h-12 w-full whitespace-nowrap rounded bg-blue-600 px-5 py-3 font-semibold text-white sm:w-auto"
        >
          Nieuw Event
        </button>
      </form>
      <p className="mt-3" role="alert">{melding}</p>
    </main>
  );
}