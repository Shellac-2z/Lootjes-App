"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { eventNaamUitId, haalEventOp } from "../../event-data";

type PersoonlijkeUitslag =
  | { status: "laden" }
  | { status: "niet-beschikbaar" }
  | { status: "nog-niet-getrokken"; naam: string }
  | { status: "klaar"; naam: string; getrokkenNaam: string }
  | { status: "fout" };

type Lootje = {
  mijn_naam: string;
  getrokken_naam: string | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isLootje(value: unknown): value is Lootje {
  return (
    isRecord(value) &&
    typeof value.mijn_naam === "string" &&
    (typeof value.getrokken_naam === "string" ||
      value.getrokken_naam === null)
  );
}

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function PersoonlijkeUitslagClient({
  eventId,
  token,
}: {
  eventId: string;
  token: string;
}) {
  const [eventNaam, setEventNaam] = useState(eventNaamUitId(eventId));
  const [uitslag, setUitslag] = useState<PersoonlijkeUitslag>({
    status: "laden",
  });

  useEffect(() => {
    let geannuleerd = false;

    async function laadUitslag() {
      if (!uuidPattern.test(token)) {
        setUitslag({ status: "niet-beschikbaar" });
        return;
      }

      try {
        const { data, error } = await supabase.rpc("bekijk_mijn_lootje", {
          p_token: token,
        });

        if (geannuleerd) {
          return;
        }
        if (error) {
          throw new Error(error.message);
        }
        if (!Array.isArray(data)) {
          throw new Error("Supabase gaf een onverwacht formaat terug.");
        }
        if (data.length === 0) {
          setUitslag({ status: "niet-beschikbaar" });
          return;
        }

        const lootje: unknown = data[0];
        if (!isLootje(lootje)) {
          throw new Error("Supabase gaf een ongeldige uitslag terug.");
        }

        try {
          const event = await haalEventOp(eventId, null);
          if (!geannuleerd && event) {
            setEventNaam(event.naam);
          }
        } catch (error) {
          console.error("De eventnaam kon niet uit Supabase worden geladen.", error);
        }

        if (geannuleerd) {
          return;
        }
        setUitslag(
          lootje.getrokken_naam
            ? {
                status: "klaar",
                naam: lootje.mijn_naam,
                getrokkenNaam: lootje.getrokken_naam,
              }
            : { status: "nog-niet-getrokken", naam: lootje.mijn_naam }
        );
      } catch (error) {
        if (!geannuleerd) {
          console.error("De persoonlijke uitslag kon niet worden opgehaald.", error);
          setUitslag({ status: "fout" });
        }
      }
    }

    void laadUitslag();
    return () => {
      geannuleerd = true;
    };
  }, [eventId, token]);

  return (
    <main className="mx-auto w-full max-w-3xl p-4 sm:p-8">
      <h1 className="text-3xl font-bold sm:text-4xl">Jouw lootje</h1>
      <p className="mt-1 text-gray-600">Event: {eventNaam}</p>
      {uitslag.status === "laden" && (
        <p className="mt-4" role="status" aria-live="polite">
          Je lootje wordt opgehaald...
        </p>
      )}
      {uitslag.status === "niet-beschikbaar" && (
        <p className="mt-4" role="alert">
          Deze persoonlijke link is niet beschikbaar.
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
          De uitslag kon niet uit Supabase worden geladen.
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
