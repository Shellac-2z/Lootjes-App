"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";

type Lootje = {
  mijn_naam: string;
  mijn_verlanglijstje: string | null;
  getrokken_naam: string | null;
  getrokken_verlanglijstje: string | null;
};

type Resultaat =
  | { status: "laden" }
  | { status: "ongeldige-link" }
  | { status: "niet-gevonden" }
  | { status: "fout" }
  | { status: "nog-niet-getrokken"; lootje: Lootje }
  | { status: "klaar"; lootje: Lootje };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isLootje(value: unknown): value is Lootje {
  return (
    isRecord(value) &&
    typeof value.mijn_naam === "string" &&
    (typeof value.mijn_verlanglijstje === "string" ||
      value.mijn_verlanglijstje === null) &&
    (typeof value.getrokken_naam === "string" ||
      value.getrokken_naam === null) &&
    (typeof value.getrokken_verlanglijstje === "string" ||
      value.getrokken_verlanglijstje === null)
  );
}

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function verlanglijstjeTekst(verlanglijstje: string | null) {
  return verlanglijstje?.trim() || "Geen verlanglijstje opgegeven.";
}

export default function LootjeResultaat({ token }: { token: string }) {
  const [resultaat, setResultaat] = useState<Resultaat>({ status: "laden" });
  const [poging, setPoging] = useState(0);

  useEffect(() => {
    let geannuleerd = false;

    void Promise.resolve()
      .then(async () => {
        if (!uuidPattern.test(token)) {
          if (!geannuleerd) {
            setResultaat({ status: "ongeldige-link" });
          }
          return;
        }

        const { data, error } = await supabase.rpc(
          "bekijk_mijn_lootje",
          { p_token: token }
        );

        if (geannuleerd) {
          return;
        }

        if (error) {
          console.error("Supabase kon het persoonlijke lootje niet ophalen.", error);
          setResultaat({ status: "fout" });
          return;
        }

        if (!Array.isArray(data)) {
          console.error("Supabase gaf een onverwacht formaat voor het persoonlijke lootje terug.");
          setResultaat({ status: "fout" });
          return;
        }

        if (data.length === 0) {
          setResultaat({ status: "niet-gevonden" });
          return;
        }

        const lootje: unknown = data[0];
        if (!isLootje(lootje)) {
          console.error("Supabase gaf ongeldige gegevens voor het persoonlijke lootje terug.");
          setResultaat({ status: "fout" });
          return;
        }

        setResultaat(
          lootje.getrokken_naam
            ? { status: "klaar", lootje }
            : { status: "nog-niet-getrokken", lootje }
        );
      })
      .catch((error: unknown) => {
        if (geannuleerd) {
          return;
        }

        console.error("Er is een fout opgetreden bij het ophalen van het persoonlijke lootje.", error);
        setResultaat({ status: "fout" });
      });

    return () => {
      geannuleerd = true;
    };
  }, [poging, token]);

  function probeerOpnieuw() {
    setResultaat({ status: "laden" });
    setPoging((huidigePoging) => huidigePoging + 1);
  }

  return (
    <main className="mx-auto min-h-screen w-full max-w-3xl p-4 text-foreground sm:p-8">
      <h1 className="rounded-2xl border border-line bg-surface p-4 text-3xl font-bold shadow-sm sm:text-4xl">
        Jouw lootje
      </h1>

      {resultaat.status === "laden" && (
        <p className="mt-4" role="status" aria-live="polite">
          Je lootje wordt opgehaald...
        </p>
      )}

      {resultaat.status === "ongeldige-link" && (
        <p className="mt-4" role="alert">
          Deze persoonlijke link bevat geen geldige token.
        </p>
      )}

      {resultaat.status === "niet-gevonden" && (
        <p className="mt-4" role="alert">
          Er is geen lootje gevonden voor deze link. Controleer of de link
          volledig is.
        </p>
      )}

      {resultaat.status === "fout" && (
        <div className="mt-4" role="alert">
          <p>Je lootje kon niet worden opgehaald. Probeer het opnieuw.</p>
          <button
            type="button"
            onClick={probeerOpnieuw}
            className="mt-3 min-h-12 rounded-xl bg-accent px-5 py-3 font-semibold text-white hover:bg-accent-hover"
          >
            Probeer opnieuw
          </button>
        </div>
      )}

      {resultaat.status === "nog-niet-getrokken" && (
        <p className="mt-4">
          Hoi {resultaat.lootje.mijn_naam}, de lootjes zijn nog niet getrokken.
        </p>
      )}

      {resultaat.status === "klaar" && (
        <div className="mt-6 space-y-5">
          <p className="rounded-2xl border border-[#efdfbd] bg-[#fff4dc] p-4 text-lg shadow-sm sm:text-xl">
              ✨ Hoi {resultaat.lootje.mijn_naam}, jij hebt getrokken:{" "}
              <strong>{resultaat.lootje.getrokken_naam}</strong> 🎁
          </p>

            <section className="rounded-2xl border border-[#efdfd6] bg-wishlist-own p-4 shadow-sm">
            <h2 className="text-xl font-semibold">Jouw verlanglijstje</h2>
            <p className="mt-2 whitespace-pre-wrap break-words">
              {verlanglijstjeTekst(resultaat.lootje.mijn_verlanglijstje)}
            </p>
          </section>

          <section className="rounded-2xl border border-[#d7e5db] bg-wishlist-gift p-4 shadow-sm">
            <h2 className="text-xl font-semibold">
              Verlanglijstje van {resultaat.lootje.getrokken_naam}
            </h2>
            <p className="mt-2 whitespace-pre-wrap break-words">
              {verlanglijstjeTekst(
                resultaat.lootje.getrokken_verlanglijstje
              )}
            </p>
          </section>
        </div>
      )}

      <Link
        href="/"
        className="mt-6 inline-flex min-h-11 items-center py-2 text-accent underline"
      >
        Terug naar start
      </Link>
    </main>
  );
}
