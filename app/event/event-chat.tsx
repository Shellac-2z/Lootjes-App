"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { supabase } from "@/lib/supabaseClient";

type ChatBericht = {
  id: string;
  tekst: string;
  aangemaakt_op: string;
  is_eigen_bericht: boolean;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isChatBericht(value: unknown): value is ChatBericht {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.tekst === "string" &&
    typeof value.aangemaakt_op === "string" &&
    Number.isFinite(Date.parse(value.aangemaakt_op)) &&
    typeof value.is_eigen_bericht === "boolean"
  );
}

const tijdFormatter = new Intl.DateTimeFormat("nl-NL", {
  dateStyle: "short",
  timeStyle: "short",
});

export default function EventChat({
  eventSlug,
  eventNaam,
  persoonlijkeToken,
}: {
  eventSlug: string;
  eventNaam: string;
  persoonlijkeToken: string | null;
}) {
  const [berichten, setBerichten] = useState<ChatBericht[]>([]);
  const [concept, setConcept] = useState("");
  const [laden, setLaden] = useState(true);
  const [berichtenBeschikbaar, setBerichtenBeschikbaar] = useState(false);
  const [bezig, setBezig] = useState(false);
  const [melding, setMelding] = useState("");
  const berichtenLijstRef = useRef<HTMLDivElement>(null);
  const scrollNaarLaatsteRef = useRef(false);

  const haalBerichtenOp = useCallback(async () => {
    const { data, error } = await supabase.rpc("bekijk_event_chat", {
      p_slug: eventSlug,
      p_token: persoonlijkeToken,
    });

    if (error) {
      throw error;
    }

    if (!Array.isArray(data) || !data.every(isChatBericht)) {
      throw new Error("Supabase gaf ongeldige chatberichten terug.");
    }

    return data;
  }, [eventSlug, persoonlijkeToken]);

  useEffect(() => {
    let actief = true;
    let eersteOphaling = true;
    let ophalenBezig = false;

    async function verversBerichten() {
      if (ophalenBezig) {
        return;
      }
      ophalenBezig = true;

      try {
        const nieuweBerichten = await haalBerichtenOp();
        if (!actief) {
          return;
        }

        if (eersteOphaling) {
          scrollNaarLaatsteRef.current = true;
        }
        setBerichten(nieuweBerichten);
        setBerichtenBeschikbaar(true);
        setMelding("");
      } catch (error) {
        if (!actief) {
          return;
        }

        console.error("De groepschat kon niet worden opgehaald.", error);
        setMelding("De groepschat kon niet worden opgehaald. Er wordt opnieuw geprobeerd.");
      } finally {
        ophalenBezig = false;
        if (actief) {
          setLaden(false);
        }
        eersteOphaling = false;
      }
    }

    void verversBerichten();
    const intervalId = window.setInterval(() => {
      void verversBerichten();
    }, 5000);

    return () => {
      actief = false;
      window.clearInterval(intervalId);
    };
  }, [haalBerichtenOp]);

  useEffect(() => {
    if (!scrollNaarLaatsteRef.current || !berichtenLijstRef.current) {
      return;
    }

    berichtenLijstRef.current.scrollTop =
      berichtenLijstRef.current.scrollHeight;
    scrollNaarLaatsteRef.current = false;
  }, [berichten]);

  async function verstuurBericht(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!persoonlijkeToken) {
      setMelding("Open je persoonlijke deelnemerslink om een bericht te plaatsen.");
      return;
    }

    const tekst = concept.trim();
    if (!tekst || tekst.length > 500) {
      setMelding("Vul een bericht in van maximaal 500 tekens.");
      return;
    }

    setBezig(true);
    setMelding("");
    try {
      const { error } = await supabase.rpc("plaats_event_chat_bericht", {
        p_slug: eventSlug,
        p_token: persoonlijkeToken,
        p_tekst: tekst,
      });

      if (error) {
        throw error;
      }
    } catch (error) {
      console.error("Het chatbericht kon niet worden verstuurd.", error);
      setMelding("Het bericht kon niet worden verstuurd. Probeer het opnieuw.");
      setBezig(false);
      return;
    }

    setConcept("");
    scrollNaarLaatsteRef.current = true;
    try {
      setBerichten(await haalBerichtenOp());
      setBerichtenBeschikbaar(true);
    } catch (error) {
      console.error(
        "Het chatbericht is verstuurd, maar de berichten konden niet worden ververst.",
        error
      );
      setMelding(
        "Je bericht is verstuurd, maar de chat kon niet worden vernieuwd. Er wordt opnieuw geprobeerd."
      );
    } finally {
      setBezig(false);
    }
  }

  return (
    <section className="mt-4 rounded-2xl border border-line bg-surface p-4 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-xl font-bold">💬 Groepschat (Anoniem)</h2>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e8f5ec] px-2.5 py-1 text-xs font-medium text-[#287346]">
          Live
        </span>
        <span className="max-w-full truncate rounded-full bg-[#fff0e9] px-2.5 py-1 text-xs font-medium text-[#854437]">
          {eventNaam}
        </span>
      </div>
      <p className="mt-1 text-sm text-gray-600">
        Stel anoniem vragen over verlanglijstjes of het event. Berichten worden
        elke vijf seconden bijgewerkt. 🤫 Anoniem voor andere deelnemers.
      </p>

      <p className="mt-3 rounded-xl border border-[#efdfbd] bg-[#fff9eb] p-3 text-sm text-[#70573a]">
        💡 Tip: vraag hier wie iets meebrengt of stel een vraag over het
        verlanglijstje.
      </p>

      <div
        ref={berichtenLijstRef}
        className="chat-history mt-3 max-h-80 min-h-44 overflow-y-auto rounded-xl border border-line p-3 sm:p-4"
        aria-label="Chatberichten"
      >
        {laden ? (
          <p className="text-sm text-gray-600" role="status">
            Chat laden...
          </p>
        ) : !berichtenBeschikbaar ? (
          <p className="text-sm text-red-700" role="alert">
            Chatberichten zijn momenteel niet beschikbaar.
          </p>
        ) : berichten.length === 0 ? (
          <p className="text-sm text-gray-600">
            Nog geen berichten. Begin gerust het gesprek.
          </p>
        ) : (
          <ol className="space-y-2">
            {berichten.map((bericht) => (
              <li
                key={bericht.id}
                className={`flex ${
                  bericht.is_eigen_bericht ? "justify-end" : "justify-start"
                }`}
              >
                <div
                  className={`flex max-w-[88%] flex-col gap-1 ${
                    bericht.is_eigen_bericht ? "items-end" : "items-start"
                  }`}
                >
                  <p className="px-1 text-xs text-gray-600">
                    {bericht.is_eigen_bericht
                      ? "Jouw bericht (Anoniem)"
                      : "Anoniem"}
                  </p>
                  <div
                    className={`rounded-2xl px-3 py-2 shadow-sm ${
                      bericht.is_eigen_bericht
                        ? "rounded-br-md bg-accent text-white"
                        : "rounded-bl-md border border-line bg-[#f0f0f0] text-foreground"
                    }`}
                  >
                    <p className="whitespace-pre-wrap break-words text-sm">
                      {bericht.tekst}
                    </p>
                  </div>
                  <time
                    dateTime={bericht.aangemaakt_op}
                    className={`px-1 text-xs text-gray-500 ${
                      bericht.is_eigen_bericht ? "text-right" : ""
                    }`}
                  >
                    {tijdFormatter.format(new Date(bericht.aangemaakt_op))}
                  </time>
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>

      {persoonlijkeToken ? (
        <form
          onSubmit={verstuurBericht}
          className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center"
        >
          <label className="min-w-0 flex-1">
            <span className="sr-only">Bericht schrijven</span>
            <input
              type="text"
              value={concept}
              onChange={(event) => setConcept(event.target.value)}
              className="min-h-11 w-full rounded-full border border-line bg-white px-4 py-2.5 text-base focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
              placeholder="Typ een bericht..."
              maxLength={500}
              aria-label="Bericht schrijven"
              disabled={bezig}
            />
          </label>
          <button
            type="submit"
            disabled={bezig || !concept.trim()}
            className="min-h-11 rounded-xl bg-accent px-4 py-2.5 font-semibold text-white hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            {bezig ? "Versturen..." : "➤ Verstuur"}
          </button>
        </form>
      ) : (
        <p className="mt-3 rounded-xl bg-muted-surface p-3 text-sm text-gray-600">
          Open je persoonlijke deelnemerslink om een bericht te plaatsen.
        </p>
      )}

      <p className="mt-2 text-xs text-gray-500">
        Berichten zijn anoniem voor deelnemers. Namen worden niet getoond; de
        chat gebruikt intern je deelnemerslink om jouw eigen berichten te
        markeren.
      </p>
      <p className="mt-2 text-sm text-red-700" role="alert" aria-live="polite">
        {melding}
      </p>
    </section>
  );
}
