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
  const [eventDatum, setEventDatum] = useState("");
  const [eventLocatie, setEventLocatie] = useState("");
  const [cadeauBudget, setCadeauBudget] = useState("");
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

    const nieuweEventLocatie = eventLocatie.trim();
    if (nieuweEventLocatie.length > 200) {
      setMelding("De locatie mag maximaal 200 tekens bevatten.");
      return;
    }

    const budget = cadeauBudget.trim() === "" ? null : Number(cadeauBudget);
    if (
      budget !== null &&
      (!Number.isFinite(budget) || budget < 0 || budget > 99999999.99)
    ) {
      setMelding("Vul een geldig cadeaubudget in euro in.");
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
        nieuwEigenaarEmail,
        eventDatum || null,
        budget,
        nieuweEventLocatie || null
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
    <main className="min-h-screen w-full bg-transparent text-foreground">
      <div className="mx-auto w-full max-w-3xl p-3 sm:p-6">
        <section className="rounded-2xl border border-line bg-surface p-4 shadow-sm sm:p-6">
          <h1 className="text-2xl font-bold leading-tight sm:text-3xl">
            🎁 Welkom bij Lootjes App
          </h1>

          <form
            onSubmit={maakEvent}
            className="mt-5 grid max-w-xl grid-cols-1 gap-2 sm:grid-cols-2"
          >
            <input
              className="min-h-11 w-full min-w-0 rounded-xl border border-line bg-white p-2.5 text-base placeholder:text-gray-400 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20 sm:col-span-2"
              placeholder="Bijv. Kerst 2026"
              aria-label="Naam van het event"
              required
              value={eventNaam}
              disabled={bezig}
              onChange={(e) => setEventNaam(e.target.value)}
            />

            <input
              className="min-h-11 w-full min-w-0 rounded-xl border border-line bg-white p-2.5 text-base placeholder:text-gray-400 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
              placeholder="Jouw naam"
              aria-label="Naam van de organisator"
              required
              value={eigenaarNaam}
              disabled={bezig}
              onChange={(e) => setEigenaarNaam(e.target.value)}
            />

            <input
              className="min-h-11 w-full min-w-0 rounded-xl border border-line bg-white p-2.5 text-base placeholder:text-gray-400 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
              placeholder="Jouw e-mailadres"
              aria-label="E-mailadres van de organisator"
              type="email"
              required
              value={eigenaarEmail}
              disabled={bezig}
              onChange={(e) => setEigenaarEmail(e.target.value)}
            />

            <label className="flex flex-col gap-1 text-sm font-medium">
              Datum van het event (optioneel)
              <input
                className="min-h-11 w-full min-w-0 rounded-xl border border-line bg-white p-2.5 text-base font-normal focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                aria-label="Datum van het event"
                type="date"
                value={eventDatum}
                disabled={bezig}
                onChange={(e) => setEventDatum(e.target.value)}
              />
            </label>

            <label className="flex flex-col gap-1 text-sm font-medium">
              Locatie van het event (optioneel)
              <input
                className="min-h-11 w-full min-w-0 rounded-xl border border-line bg-white p-2.5 text-base font-normal placeholder:text-gray-400 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                aria-label="Locatie van het event"
                placeholder="Bijv. Thuis bij Emma"
                maxLength={200}
                value={eventLocatie}
                disabled={bezig}
                onChange={(e) => setEventLocatie(e.target.value)}
              />
            </label>

            <label className="flex flex-col gap-1 text-sm font-medium">
              Cadeaubudget in euro (optioneel)
              <input
                className="min-h-11 w-full min-w-0 rounded-xl border border-line bg-white p-2.5 text-base font-normal focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                aria-label="Cadeaubudget in euro"
                type="number"
                inputMode="decimal"
                min="0"
                max="99999999.99"
                step="0.01"
                placeholder="Bijv. 25,00"
                value={cadeauBudget}
                disabled={bezig}
                onChange={(e) => setCadeauBudget(e.target.value)}
              />
            </label>

            <button
              type="submit"
              disabled={bezig}
              className="mt-2 min-h-11 w-full whitespace-nowrap rounded-xl bg-accent px-5 py-2.5 font-semibold text-white hover:bg-accent-hover disabled:opacity-50 sm:col-span-2 sm:w-fit"
            >
              {bezig ? "Event aanmaken..." : "Nieuw Event"}
            </button>
          </form>
          <p className="mt-3 text-sm text-red-700" role="alert">
            {melding}
          </p>
        </section>
      </div>
    </main>
  );
}