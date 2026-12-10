"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  beheerTokenStorageKey,
  maakGroep,
} from "./event/event-data";

export default function Home() {
  const [eventNaam, setEventNaam] = useState("");
  const [eigenaarNaam, setEigenaarNaam] = useState("");
  const [eigenaarEmail, setEigenaarEmail] = useState("");
  const [melding, setMelding] = useState("");
  const [bezig, setBezig] = useState(false);
  const router = useRouter();

  async function maakEvent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nieuweEventNaam = eventNaam.trim();
    const nieuweEigenaarNaam = eigenaarNaam.trim();
    const nieuwEigenaarEmail = eigenaarEmail.trim();
    if (!nieuweEventNaam || !nieuweEigenaarNaam || !nieuwEigenaarEmail) {
      setMelding("Vul de eventnaam, jouw naam en e-mailadres in.");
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
      const { beheerToken, persoonlijkeToken } = await maakGroep(
        eventId,
        nieuweEventNaam,
        nieuweEigenaarNaam,
        nieuwEigenaarEmail
      );
      try {
        window.localStorage.setItem(
          beheerTokenStorageKey(eventId),
          beheerToken
        );
      } catch (error) {
        console.error("De beheertoken kon niet lokaal worden bewaard.", error);
      }
      router.push(
        `/event/${eventId}?beheer=${encodeURIComponent(beheerToken)}&persoonlijk=${encodeURIComponent(persoonlijkeToken)}`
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
        className="mt-8 grid max-w-xl grid-cols-1 gap-3 sm:grid-cols-2"
      >
        <input
          className="min-h-12 w-full min-w-0 rounded border p-3 text-base sm:col-span-2"
          placeholder="Bijv. Kerst 2026"
          aria-label="Naam van het event"
          required
          value={eventNaam}
          disabled={bezig}
          onChange={(e) =>
            setEventNaam(e.target.value)
          }
        />

        <input
          className="min-h-12 w-full min-w-0 rounded border p-3 text-base"
          placeholder="Jouw naam"
          aria-label="Naam van de organisator"
          required
          value={eigenaarNaam}
          disabled={bezig}
          onChange={(e) => setEigenaarNaam(e.target.value)}
        />

        <input
          className="min-h-12 w-full min-w-0 rounded border p-3 text-base"
          placeholder="Jouw e-mailadres"
          aria-label="E-mailadres van de organisator"
          type="email"
          required
          value={eigenaarEmail}
          disabled={bezig}
          onChange={(e) => setEigenaarEmail(e.target.value)}
        />

        <button
          type="submit"
          disabled={bezig}
          className="min-h-12 w-full whitespace-nowrap rounded bg-blue-600 px-5 py-3 font-semibold text-white disabled:opacity-50 sm:col-span-2 sm:w-fit"
        >
          {bezig ? "Event aanmaken..." : "Nieuw Event"}
        </button>
      </form>
      <p className="mt-3" role="alert">{melding}</p>
    </main>
  );
}