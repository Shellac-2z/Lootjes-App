"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  beheerTokenStorageKey,
  maakGroep,
} from "./event/event-data";

export default function Home() {
  const [eventNaam, setEventNaam] = useState("");
  const [melding, setMelding] = useState("");
  const [bezig, setBezig] = useState(false);
  const router = useRouter();

  async function maakEvent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nieuweEventNaam = eventNaam.trim();
    if (!nieuweEventNaam) {
      setMelding("Voer een naam in.");
      return;
    }

    const slugBasis = nieuweEventNaam
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 80)
      .replace(/-+$/g, "");
    const eventId = `${slugBasis || "event"}-${crypto
      .randomUUID()
      .replaceAll("-", "")
      .slice(0, 8)}`;

    setBezig(true);
    try {
      const beheerToken = await maakGroep(eventId, nieuweEventNaam);
      try {
        window.localStorage.setItem(
          beheerTokenStorageKey(eventId),
          beheerToken
        );
      } catch (error) {
        console.error("De beheertoken kon niet lokaal worden bewaard.", error);
      }
      router.push(
        `/event/${eventId}?beheer=${encodeURIComponent(beheerToken)}`
      );
    } catch (error) {
      console.error("Het event kon niet in Supabase worden aangemaakt.", error);
      setMelding(
        "Het event kon niet worden aangemaakt. Controleer of de Supabase-migratie is uitgevoerd en probeer opnieuw."
      );
      setBezig(false);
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
          disabled={bezig}
          onChange={(e) =>
            setEventNaam(e.target.value)
          }
        />

        <button
          type="submit"
          disabled={bezig}
          className="min-h-12 w-full whitespace-nowrap rounded bg-blue-600 px-5 py-3 font-semibold text-white disabled:opacity-50 sm:w-auto"
        >
          {bezig ? "Event aanmaken..." : "Nieuw Event"}
        </button>
      </form>
      <p className="mt-3" role="alert">{melding}</p>
    </main>
  );
}