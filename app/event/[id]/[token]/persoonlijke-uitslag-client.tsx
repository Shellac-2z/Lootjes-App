"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import {
  formatteerCadeauBudget,
  formatteerEventDatum,
  eventNaamUitId,
  haalPersoonlijkEventOp,
  isUuid,
  persoonlijkeTokenStorageKey,
  slaVerlanglijstOp,
  type PersoonlijkEvent,
  type VerlanglijstItem,
} from "../../event-data";
import WishlistText from "../../wishlist-text";

type PaginaStatus = "laden" | "klaar" | "niet-beschikbaar" | "fout";

function metVolgorde(items: VerlanglijstItem[]) {
  return items.map((item, volgorde) => ({ ...item, volgorde }));
}

export default function PersoonlijkeUitslagClient({
  eventId,
  token,
}: {
  eventId: string;
  token: string;
}) {
  const [status, setStatus] = useState<PaginaStatus>("laden");
  const [persoonlijkEvent, setPersoonlijkEvent] =
    useState<PersoonlijkEvent | null>(null);
  const [items, setItems] = useState<VerlanglijstItem[]>([]);
  const [nieuwItem, setNieuwItem] = useState("");
  const [melding, setMelding] = useState("");
  const [bezig, setBezig] = useState(false);
  const [sleepItemId, setSleepItemId] = useState<string | null>(null);
  const [bewerkenItemId, setBewerkenItemId] = useState<string | null>(null);
  const [bewerkTekst, setBewerkTekst] = useState("");

  useEffect(() => {
    let actief = true;

    void Promise.resolve().then(async () => {
      if (!isUuid(token)) {
        setStatus("niet-beschikbaar");
        return;
      }

      try {
        window.localStorage.setItem(
          persoonlijkeTokenStorageKey(eventId),
          token
        );
      } catch (error) {
        console.error("De persoonlijke token kon niet lokaal worden bewaard.", error);
      }

      try {
        const data = await haalPersoonlijkEventOp(token);
        if (!actief) {
          return;
        }
        if (!data) {
          setStatus("niet-beschikbaar");
          return;
        }

        setPersoonlijkEvent(data);
        setItems(data.mijnVerlanglijst);
        setStatus("klaar");
      } catch (error) {
        if (actief) {
          console.error("Het persoonlijke event kon niet worden geladen.", error);
          setStatus("fout");
        }
      }
    });

    return () => {
      actief = false;
    };
  }, [eventId, token]);

  async function bewaarLijst(nieuweItems: VerlanglijstItem[]) {
    setBezig(true);
    setMelding("");
    try {
      const gesorteerdeItems = metVolgorde(nieuweItems);
      await slaVerlanglijstOp(token, gesorteerdeItems);
      setItems(gesorteerdeItems);
      setMelding("Je verlanglijst is bijgewerkt.");
      return true;
    } catch (error) {
      console.error("Het verlanglijstje kon niet worden opgeslagen.", error);
      setMelding("Je verlanglijst kon niet worden opgeslagen. Probeer opnieuw.");
      return false;
    } finally {
      setBezig(false);
    }
  }

  async function voegItemToe(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const tekst = nieuwItem.trim();
    if (items.length >= 100) {
      setMelding("Een verlanglijst mag maximaal 100 items bevatten.");
      return;
    }
    if (!tekst || tekst.length > 300) {
      setMelding("Vul een item in van maximaal 300 tekens.");
      return;
    }

    const opgeslagen = await bewaarLijst([
      ...items,
      {
        id: crypto.randomUUID(),
        tekst,
        volgorde: items.length,
        gereserveerd: null,
      },
    ]);
    if (opgeslagen) {
      setNieuwItem("");
    }
  }

  function verwijderItem(itemId: string) {
    const overgeblevenItems = items.filter((item) => item.id !== itemId);
    void bewaarLijst(overgeblevenItems);
  }

  async function bewaarItemWijziging(itemId: string) {
    const tekst = bewerkTekst.trim();
    if (!tekst || tekst.length > 300) {
      setMelding("Vul een item in van maximaal 300 tekens.");
      return;
    }

    const nieuweItems = items.map((item) =>
      item.id === itemId ? { ...item, tekst } : item
    );
    if (await bewaarLijst(nieuweItems)) {
      setBewerkenItemId(null);
      setBewerkTekst("");
    }
  }

  function verplaatsItem(vanId: string, naarId: string) {
    const vanIndex = items.findIndex((item) => item.id === vanId);
    const naarIndex = items.findIndex((item) => item.id === naarId);
    if (vanIndex < 0 || naarIndex < 0 || vanIndex === naarIndex) {
      return;
    }

    const nieuweItems = [...items];
    const [verplaatstItem] = nieuweItems.splice(vanIndex, 1);
    nieuweItems.splice(naarIndex, 0, verplaatstItem);
    void bewaarLijst(nieuweItems);
  }

  function verplaatsEenPlek(index: number, richting: -1 | 1) {
    const doelIndex = index + richting;
    if (doelIndex < 0 || doelIndex >= items.length) {
      return;
    }
    verplaatsItem(items[index].id, items[doelIndex].id);
  }

  const eventNaam =
    persoonlijkEvent?.eventNaam || eventNaamUitId(eventId);
  const eventDatum = formatteerEventDatum(
    persoonlijkEvent?.eventDatum ?? null
  );
  const cadeauBudget = formatteerCadeauBudget(
    persoonlijkEvent?.cadeauBudget ?? null
  );

  return (
    <main className="min-h-screen w-full bg-transparent text-foreground">
      <div className="mx-auto w-full max-w-3xl p-3 sm:p-6">
        <header className="rounded-2xl border border-line bg-surface p-4 shadow-sm sm:p-6">
          <h1 className="break-words text-2xl font-bold sm:text-3xl">
            Jouw lootje
          </h1>
          <p className="mt-1 text-sm text-gray-600">Event: {eventNaam}</p>
          {(eventDatum || cadeauBudget) && (
            <div className="mt-3 flex flex-wrap gap-2 text-sm">
              {eventDatum && (
                <p className="rounded-xl bg-muted-surface px-3 py-2">
                  Datum: {eventDatum}
                </p>
              )}
              {cadeauBudget && (
                <p className="rounded-xl bg-muted-surface px-3 py-2">
                  Cadeaubudget: {cadeauBudget}
                </p>
              )}
            </div>
          )}
        </header>

      {status === "laden" && (
        <p className="mt-4" role="status" aria-live="polite">
          Je persoonlijke event wordt opgehaald...
        </p>
      )}
      {status === "niet-beschikbaar" && (
        <p className="mt-4" role="alert">
          Deze persoonlijke link is niet beschikbaar.
        </p>
      )}
      {status === "fout" && (
        <p className="mt-4" role="alert">
          Je persoonlijke event kon niet uit Supabase worden geladen.
        </p>
      )}

      {status === "klaar" && persoonlijkEvent && (
        <>
          <section className="mt-4 rounded-2xl border border-[#efdfbd] bg-[#fff4dc] p-4 shadow-sm sm:p-6">
          {persoonlijkEvent.getrokkenNaam ? (
            <p className="text-base sm:text-lg">
              ✨ Hoi {persoonlijkEvent.mijnNaam}, jij hebt getrokken:{" "}
              <strong>{persoonlijkEvent.getrokkenNaam}</strong> 🎁
            </p>
          ) : (
            <p className="mt-4">
              Hoi {persoonlijkEvent.mijnNaam}, de lootjes zijn nog niet
              getrokken.
            </p>
          )}
          </section>

          <section className="mt-4 rounded-2xl border border-line bg-surface p-4 shadow-sm sm:p-6">
            <h2 className="text-xl font-bold">Jouw verlanglijstje</h2>
            <p className="mt-1 text-sm text-gray-600">
              Sleep items om de volgorde te veranderen of gebruik de
              pijltjes. Reserveringsstatussen van je eigen items zijn verborgen.
            </p>

            <form
              onSubmit={voegItemToe}
              className="mt-3 flex flex-col gap-2 sm:flex-row"
            >
              <input
                className="min-h-11 min-w-0 flex-1 rounded-xl border border-line bg-white p-2.5 text-base focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                placeholder="Bijv. een boek"
                aria-label="Nieuw item voor je verlanglijst"
                maxLength={300}
                required
                disabled={bezig || items.length >= 100}
                value={nieuwItem}
                onChange={(event) => setNieuwItem(event.target.value)}
              />
              <button
                type="submit"
                disabled={bezig || items.length >= 100}
                className="min-h-11 rounded-xl bg-accent px-4 py-2.5 font-semibold text-white hover:bg-accent-hover disabled:opacity-50"
              >
                Item toevoegen
              </button>
            </form>

            {items.length === 0 ? (
              <p className="mt-3 text-sm text-gray-600">
                Je hebt nog geen items toegevoegd.
              </p>
            ) : (
              <ol className="mt-3 space-y-1.5">
                {items.map((item, index) => (
                  <li
                    key={item.id}
                    draggable={!bezig}
                    onDragStart={(event) => {
                      setSleepItemId(item.id);
                      event.dataTransfer.effectAllowed = "move";
                      event.dataTransfer.setData("text/plain", item.id);
                    }}
                    onDragOver={(event) => event.preventDefault()}
                    onDrop={(event) => {
                      event.preventDefault();
                      const vanId =
                        event.dataTransfer.getData("text/plain") ||
                        sleepItemId;
                      if (vanId) {
                        verplaatsItem(vanId, item.id);
                      }
                      setSleepItemId(null);
                    }}
                    onDragEnd={() => setSleepItemId(null)}
                    className={`flex cursor-grab flex-col gap-2 rounded-xl border p-2 text-sm active:cursor-grabbing sm:flex-row sm:items-center sm:justify-between ${
                      item.gereserveerd
                        ? "border-gray-200 bg-gray-100 text-gray-500"
                        : "border-[#efdfd6] bg-wishlist-own text-foreground"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="hidden text-lg text-[#aa9a8d] sm:inline"
                    >
                      ⠿
                    </span>
                    <div className="min-w-0 flex-1">
                      {bewerkenItemId === item.id ? (
                        <form
                          className="flex flex-col gap-2"
                          onSubmit={(event) => {
                            event.preventDefault();
                            void bewaarItemWijziging(item.id);
                          }}
                        >
                          <input
                            autoFocus
                            className="min-h-11 w-full rounded-xl border border-line bg-white p-2 text-base text-gray-900 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                            aria-label="Verlanglijstitem aanpassen"
                            maxLength={300}
                            value={bewerkTekst}
                            disabled={bezig}
                            onChange={(event) =>
                              setBewerkTekst(event.target.value)
                            }
                          />
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="submit"
                              disabled={bezig}
                              className="min-h-11 rounded-xl border border-line bg-white px-3 text-accent disabled:opacity-40"
                            >
                              Opslaan
                            </button>
                            <button
                              type="button"
                              disabled={bezig}
                              onClick={() => {
                                setBewerkenItemId(null);
                                setBewerkTekst("");
                              }}
                              className="min-h-11 rounded-xl border border-line bg-white px-3 text-gray-700 disabled:opacity-40"
                            >
                              Annuleren
                            </button>
                          </div>
                        </form>
                      ) : (
                        <WishlistText text={item.tekst} />
                      )}
                      {item.gereserveerd && (
                        <span className="ml-2 whitespace-nowrap font-semibold text-red-600">
                          Gereserveerd
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={bezig || index === 0}
                        onClick={() => verplaatsEenPlek(index, -1)}
                        aria-label={`Verplaats ${item.tekst} omhoog`}
                        className="min-h-11 min-w-11 rounded-xl border border-line bg-white px-3 text-accent disabled:opacity-40"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        disabled={bezig || index === items.length - 1}
                        onClick={() => verplaatsEenPlek(index, 1)}
                        aria-label={`Verplaats ${item.tekst} omlaag`}
                        className="min-h-11 min-w-11 rounded-xl border border-line bg-white px-3 text-accent disabled:opacity-40"
                      >
                        ↓
                      </button>
                      {bewerkenItemId !== item.id && (
                        <button
                          type="button"
                          disabled={bezig}
                          onClick={() => {
                            setBewerkenItemId(item.id);
                            setBewerkTekst(item.tekst);
                          }}
                          className="min-h-11 rounded-xl border border-line bg-white px-3 text-accent disabled:opacity-40"
                        >
                          Aanpassen
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={bezig}
                        onClick={() => verwijderItem(item.id)}
                        className="min-h-11 rounded-xl border border-line bg-white px-3 text-red-700 disabled:opacity-40"
                      >
                        Verwijder
                      </button>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>

          {persoonlijkEvent.getrokkenNaam && (
            <section className="mt-4 rounded-2xl border border-line bg-surface p-4 shadow-sm sm:p-6">
              <h2 className="text-xl font-bold">
                Verlanglijstje van {persoonlijkEvent.getrokkenNaam}
              </h2>
              {persoonlijkEvent.getrokkenVerlanglijst.length === 0 ? (
                <p className="mt-2 text-sm text-gray-600">
                  Deze deelnemer heeft nog geen items toegevoegd.
                </p>
              ) : (
                <ul className="mt-3 space-y-1.5">
                  {persoonlijkEvent.getrokkenVerlanglijst.map((item) => (
                    <li
                      key={item.id}
                      className={`rounded-xl border p-2 text-sm ${
                        item.gereserveerd
                          ? "border-gray-200 bg-gray-100 text-gray-500"
                          : "border-[#d7e5db] bg-wishlist-gift text-[#263a2d]"
                      }`}
                    >
                      <span aria-hidden="true" className="mr-1">
                        🎁
                      </span>
                      <WishlistText text={item.tekst} />
                      {item.gereserveerd && (
                        <span className="ml-2 whitespace-nowrap font-semibold text-red-600">
                          Gereserveerd
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </>
      )}

      <p className="mt-4 text-sm" role="status" aria-live="polite">
        {bezig ? "Bezig met opslaan..." : melding}
      </p>
      <Link
        href={`/event/${eventId}?persoonlijk=${encodeURIComponent(token)}`}
        className="mt-4 inline-flex min-h-11 items-center rounded-xl border border-line bg-surface px-3 py-2 text-sm text-accent underline shadow-sm"
      >
        Terug naar het event
      </Link>
      </div>
    </main>
  );
}
