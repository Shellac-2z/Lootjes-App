"use client";

import {
  useCallback,
  useEffect,
  useState,
  type DragEvent,
  type FormEvent,
} from "react";
import { supabase } from "@/lib/supabaseClient";

const CATEGORIEEN = [
  {
    value: "voorgerecht",
    label: "Voorgerecht",
    heading: "🥖 Voorgerechten & Hapjes",
  },
  {
    value: "hoofdgerecht",
    label: "Hoofdgerecht",
    heading: "🍲 Hoofdgerechten",
  },
  {
    value: "dessert",
    label: "Dessert",
    heading: "🍰 Desserts & Toetjes",
  },
  {
    value: "drankjes",
    label: "Drankjes",
    heading: "🍷 Drankjes",
  },
] as const;

type Categorie = (typeof CATEGORIEEN)[number]["value"];
type Filter = "alles" | "van-mij" | "gezocht";

type EtenItem = {
  id: string;
  naam: string;
  category: Categorie;
  position: number;
  reserved_by_participant_id: string | null;
  reserved_by_name: string | null;
};

type EtenBord = {
  current_participant_id: string | null;
  current_participant_name: string | null;
  items: EtenItem[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isCategorie(value: unknown): value is Categorie {
  return CATEGORIEEN.some((categorie) => categorie.value === value);
}

function leesEtenItem(value: unknown): value is EtenItem {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.naam === "string" &&
    isCategorie(value.category) &&
    typeof value.position === "number" &&
    Number.isInteger(value.position) &&
    value.position >= 0 &&
    (typeof value.reserved_by_participant_id === "string" ||
      value.reserved_by_participant_id === null) &&
    (typeof value.reserved_by_name === "string" ||
      value.reserved_by_name === null)
  );
}

function leesEtenBord(value: unknown): EtenBord {
  if (
    !isRecord(value) ||
    (typeof value.current_participant_id !== "string" &&
      value.current_participant_id !== null) ||
    (typeof value.current_participant_name !== "string" &&
      value.current_participant_name !== null) ||
    !Array.isArray(value.items) ||
    !value.items.every(leesEtenItem)
  ) {
    throw new Error("Supabase gaf ongeldige gegevens voor eten en drinken terug.");
  }

  return {
    current_participant_id: value.current_participant_id,
    current_participant_name: value.current_participant_name,
    items: value.items,
  };
}

export default function EventFood({
  eventSlug,
  eventNaam,
  persoonlijkeToken,
}: {
  eventSlug: string;
  eventNaam: string;
  persoonlijkeToken: string | null;
}) {
  const [bord, setBord] = useState<EtenBord | null>(null);
  const [laden, setLaden] = useState(true);
  const [herlaadVersie, setHerlaadVersie] = useState(0);
  const [bezig, setBezig] = useState(false);
  const [melding, setMelding] = useState("");
  const [nieuwItem, setNieuwItem] = useState("");
  const [nieuweCategorie, setNieuweCategorie] =
    useState<Categorie>("voorgerecht");
  const [filter, setFilter] = useState<Filter>("alles");
  const [bewerkenItemId, setBewerkenItemId] = useState<string | null>(null);
  const [bewerkNaam, setBewerkNaam] = useState("");
  const [bewerkCategorie, setBewerkCategorie] =
    useState<Categorie>("voorgerecht");
  const [sleepItemId, setSleepItemId] = useState<string | null>(null);

  const haalBordOp = useCallback(async () => {
    const { data, error } = await supabase.rpc("bekijk_event_eten_drinken", {
      p_slug: eventSlug,
      p_deelnemer_token: persoonlijkeToken,
    });

    if (error) {
      throw new Error(error.message);
    }
    if (data === null) {
      throw new Error("Dit event kon niet worden gevonden.");
    }

    return leesEtenBord(data);
  }, [eventSlug, persoonlijkeToken]);

  useEffect(() => {
    let actief = true;
    let ophalenBezig = false;
    let intervalId: number | null = null;

    async function verversBord() {
      if (ophalenBezig) {
        return;
      }
      ophalenBezig = true;

      try {
        const nieuwBord = await haalBordOp();
        if (actief) {
          setBord(nieuwBord);
          setMelding("");
          if (intervalId === null) {
            intervalId = window.setInterval(() => {
              void verversBord();
            }, 10000);
          }
        }
      } catch (error) {
        if (actief) {
          console.error("De eten- en drinklijst kon niet worden opgehaald.", error);
          setMelding(
            "De lijst kon niet worden geladen. Controleer of de Supabase-migratie is uitgevoerd."
          );
          if (intervalId !== null) {
            window.clearInterval(intervalId);
            intervalId = null;
          }
        }
      } finally {
        ophalenBezig = false;
        if (actief) {
          setLaden(false);
        }
      }
    }

    void verversBord();

    return () => {
      actief = false;
      if (intervalId !== null) {
        window.clearInterval(intervalId);
      }
    };
  }, [haalBordOp, herlaadVersie]);

  async function voerActieUit(actie: () => Promise<void>) {
    setBezig(true);
    setMelding("");

    try {
      await actie();
      setBord(await haalBordOp());
      return true;
    } catch (error) {
      console.error("De eten- of drinklijst kon niet worden bijgewerkt.", error);
      setMelding(
        error instanceof Error
          ? error.message
          : "De wijziging kon niet worden opgeslagen."
      );
      return false;
    } finally {
      setBezig(false);
    }
  }

  async function voerRpcUit(
    naam: string,
    parameters: Record<string, unknown>
  ) {
    const { error } = await supabase.rpc(naam, parameters);
    if (error) {
      throw new Error(error.message);
    }
  }

  async function voegItemToe(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const naam = nieuwItem.trim();
    if (!persoonlijkeToken || !naam) {
      return;
    }

    const opgeslagen = await voerActieUit(async () => {
      await voerRpcUit("voeg_event_eten_drinken_item_toe", {
        p_slug: eventSlug,
        p_deelnemer_token: persoonlijkeToken,
        p_naam: naam,
        p_category: nieuweCategorie,
      });
    });
    if (opgeslagen) {
      setNieuwItem("");
    }
  }

  function beginBewerken(item: EtenItem) {
    setBewerkenItemId(item.id);
    setBewerkNaam(item.naam);
    setBewerkCategorie(item.category);
  }

  async function slaItemOp(event: FormEvent<HTMLFormElement>, itemId: string) {
    event.preventDefault();
    if (!persoonlijkeToken) {
      return;
    }

    const opgeslagen = await voerActieUit(async () => {
      await voerRpcUit("pas_event_eten_drinken_item_aan", {
        p_slug: eventSlug,
        p_deelnemer_token: persoonlijkeToken,
        p_item_id: itemId,
        p_naam: bewerkNaam.trim(),
        p_category: bewerkCategorie,
      });
    });
    if (opgeslagen) {
      setBewerkenItemId(null);
    }
  }

  async function reserveerItem(itemId: string) {
    if (!persoonlijkeToken) {
      return;
    }
    await voerActieUit(() =>
      voerRpcUit("reserveer_event_eten_drinken_item", {
        p_slug: eventSlug,
        p_deelnemer_token: persoonlijkeToken,
        p_item_id: itemId,
      })
    );
  }

  async function geefItemVrij(itemId: string) {
    if (!persoonlijkeToken) {
      return;
    }
    const vrijgegeven = await voerActieUit(() =>
      voerRpcUit("geef_event_eten_drinken_item_vrij", {
        p_slug: eventSlug,
        p_deelnemer_token: persoonlijkeToken,
        p_item_id: itemId,
      })
    );
    if (vrijgegeven) {
      setBewerkenItemId(null);
    }
  }

  async function verwijderItem(itemId: string) {
    if (
      !persoonlijkeToken ||
      !window.confirm("Weet je zeker dat je dit item wilt verwijderen?")
    ) {
      return;
    }
    const verwijderd = await voerActieUit(() =>
      voerRpcUit("verwijder_event_eten_drinken_item", {
        p_slug: eventSlug,
        p_deelnemer_token: persoonlijkeToken,
        p_item_id: itemId,
      })
    );
    if (verwijderd) {
      setBewerkenItemId(null);
    }
  }

  async function verplaatsItem(
    itemId: string,
    category: Categorie,
    position: number
  ) {
    if (!persoonlijkeToken) {
      return;
    }
    await voerActieUit(() =>
      voerRpcUit("verplaats_event_eten_drinken_item", {
        p_slug: eventSlug,
        p_deelnemer_token: persoonlijkeToken,
        p_item_id: itemId,
        p_category: category,
        p_position: position,
      })
    );
  }

  function startSleep(event: DragEvent<HTMLElement>, itemId: string) {
    if (!persoonlijkeToken || bewerkenItemId) {
      event.preventDefault();
      return;
    }
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", itemId);
    setSleepItemId(itemId);
  }

  function dropOpItem(
    event: DragEvent<HTMLElement>,
    doelItem: EtenItem
  ) {
    event.preventDefault();
    event.stopPropagation();
    const itemId = event.dataTransfer.getData("text/plain") || sleepItemId;
    if (!itemId || itemId === doelItem.id) {
      setSleepItemId(null);
      return;
    }

    const bounds = event.currentTarget.getBoundingClientRect();
    const position =
      event.clientY > bounds.top + bounds.height / 2
        ? doelItem.position + 1
        : doelItem.position;
    void verplaatsItem(itemId, doelItem.category, position);
    setSleepItemId(null);
  }

  function dropInCategorie(
    event: DragEvent<HTMLElement>,
    category: Categorie
  ) {
    event.preventDefault();
    const itemId = event.dataTransfer.getData("text/plain") || sleepItemId;
    if (!itemId) {
      return;
    }
    const position = bord?.items.filter(
      (item) => item.category === category && item.id !== itemId
    ).length ?? 0;
    void verplaatsItem(itemId, category, position);
    setSleepItemId(null);
  }

  const items = bord?.items ?? [];
  const huidigeDeelnemerId = bord?.current_participant_id ?? null;
  const aantalVanMij = huidigeDeelnemerId
    ? items.filter(
        (item) => item.reserved_by_participant_id === huidigeDeelnemerId
      ).length
    : 0;
  const aantalGezocht = items.filter(
    (item) => item.reserved_by_participant_id === null
  ).length;
  const zichtbareItems = items.filter((item) => {
    if (filter === "van-mij") {
      return (
        huidigeDeelnemerId !== null &&
        item.reserved_by_participant_id === huidigeDeelnemerId
      );
    }
    if (filter === "gezocht") {
      return item.reserved_by_participant_id === null;
    }
    return true;
  });
  const totaalLabel = bord ? items.length : "…";
  const vanMijLabel = bord ? aantalVanMij : "…";
  const gezochtLabel = bord ? aantalGezocht : "…";

  return (
    <section className="mt-4 rounded-[24px] border border-line bg-white p-4 shadow-[0_8px_30px_rgba(26,35,50,0.05)] sm:p-6 lg:p-8">
      <header>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h2 className="text-xl font-bold">🍲 Eten &amp; drinken regelen</h2>
          <span className="rounded-full bg-[#E2EBE5] px-2.5 py-1 text-xs font-semibold text-[#2D5A27]">
            • {totaalLabel} items
          </span>
          <span className="text-sm text-gray-600">{eventNaam}</span>
        </div>
        <p className="mt-1 text-sm text-gray-600">
          Wie neemt wat mee? Claim een item, voeg iets toe of sleep items tussen
          categorieën.
        </p>
      </header>

      <form
        onSubmit={voegItemToe}
        className="mt-4 flex flex-col gap-2 sm:flex-row"
      >
        <input
          className="min-h-10 min-w-0 flex-1 rounded-xl border border-line bg-white px-3 py-2 text-sm focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
          placeholder="Bijv. Stokbrood met kruidenboter of 6x speciaalbier"
          aria-label="Nieuw eten- of drinkitem"
          maxLength={200}
          value={nieuwItem}
          disabled={!persoonlijkeToken || bezig}
          onChange={(event) => setNieuwItem(event.target.value)}
        />
        <select
          className="min-h-10 rounded-xl border border-line bg-white px-3 py-2 text-sm focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
          aria-label="Categorie van het item"
          value={nieuweCategorie}
          disabled={!persoonlijkeToken || bezig}
          onChange={(event) => {
            if (isCategorie(event.target.value)) {
              setNieuweCategorie(event.target.value);
            }
          }}
        >
          {CATEGORIEEN.map((categorie) => (
            <option key={categorie.value} value={categorie.value}>
              {categorie.label}
            </option>
          ))}
        </select>
        <button
          type="submit"
          disabled={!persoonlijkeToken || bezig || !nieuwItem.trim()}
          className="min-h-10 rounded-xl bg-[#B83B26] px-4 py-2 text-sm font-semibold text-white hover:bg-[#9E2A2B] disabled:cursor-not-allowed disabled:opacity-50"
        >
          + Toevoegen
        </button>
      </form>

      <div className="mt-3 flex flex-wrap gap-2" aria-label="Filter items">
        {(
          [
            ["alles", `Alles tonen (${totaalLabel})`],
            ["van-mij", `🙋 Wat ik meeneem (${vanMijLabel})`],
            ["gezocht", `⚠️ Nog gezocht (${gezochtLabel})`],
          ] as const
        ).map(([waarde, label]) => (
          <button
            key={waarde}
            type="button"
            aria-pressed={filter === waarde}
            onClick={() => setFilter(waarde)}
            className={`min-h-9 rounded-full border px-3 py-1 text-sm ${
              filter === waarde
                ? "border-[#B83B26] bg-[#FFF4E6] text-[#B83B26]"
                : "border-gray-200 bg-gray-100 text-gray-700 hover:bg-gray-200"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {melding && (
        <div className="mt-3">
          <p className="text-sm text-red-700" role="alert">
            {melding}
          </p>
          {!bord && !laden && (
            <button
              type="button"
              onClick={() => {
                setLaden(true);
                setHerlaadVersie((versie) => versie + 1);
              }}
              className="mt-2 min-h-9 rounded-lg border border-line bg-white px-3 py-1.5 text-sm text-foreground"
            >
              Opnieuw proberen
            </button>
          )}
        </div>
      )}
      {!persoonlijkeToken && (
        <p className="mt-3 text-sm text-gray-600">
          Open je persoonlijke deelnemerslink om items toe te voegen,
          reserveren of aan te passen.
        </p>
      )}
      {laden && (
        <p className="mt-4 text-sm text-gray-600" role="status">
          Eten- en drinkitems laden...
        </p>
      )}

      <div className="mt-5 space-y-4">
        {CATEGORIEEN.map((categorie) => {
          const categorieItems = zichtbareItems
            .filter((item) => item.category === categorie.value)
            .sort((a, b) => a.position - b.position);

          return (
            <section
              key={categorie.value}
              aria-label={categorie.heading}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => dropInCategorie(event, categorie.value)}
            >
              <h3 className="text-base font-semibold text-foreground">
                {categorie.heading}
              </h3>
              <div className="mt-2 space-y-1.5">
                {categorieItems.map((item) => {
                  const isVanMij =
                    huidigeDeelnemerId !== null &&
                    item.reserved_by_participant_id === huidigeDeelnemerId;
                  const isBewerken = bewerkenItemId === item.id;
                  const magDubbelklikBewerken =
                    Boolean(persoonlijkeToken) &&
                    !bezig &&
                    !isBewerken &&
                    (item.reserved_by_participant_id === null || isVanMij);

                  return (
                    <article
                      key={item.id}
                      onDragOver={(event) => event.preventDefault()}
                      onDrop={(event) => dropOpItem(event, item)}
                      className={`rounded-xl border px-2.5 py-2 ${
                        isVanMij
                          ? "border-[#F5D99B] bg-[#FFF9EB]"
                          : "border-line bg-[#FFFDFB]"
                      } ${sleepItemId === item.id ? "opacity-50" : ""}`}
                    >
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                        <div className="flex min-w-0 items-center gap-2 sm:flex-1">
                          <span
                            aria-hidden="true"
                            title="Sleep om de volgorde of categorie te wijzigen"
                            draggable={
                              Boolean(persoonlijkeToken) &&
                              !bezig &&
                              !isBewerken
                            }
                            onDragStart={(event) => startSleep(event, item.id)}
                            onDragEnd={() => setSleepItemId(null)}
                            className={`select-none text-sm text-gray-400 ${
                              persoonlijkeToken && !isBewerken
                                ? "cursor-grab"
                                : ""
                            }`}
                          >
                            ⋮⋮
                          </span>
                          <span
                            title={
                              magDubbelklikBewerken
                                ? "Dubbelklik om dit item te wijzigen"
                                : undefined
                            }
                            onDoubleClick={() => {
                              if (magDubbelklikBewerken) {
                                beginBewerken(item);
                              }
                            }}
                            className={`min-w-0 flex-1 truncate whitespace-nowrap text-sm text-foreground ${
                              magDubbelklikBewerken ? "cursor-pointer" : ""
                            }`}
                          >
                            {item.naam}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pl-6 sm:ml-auto sm:pl-0">
                          {item.reserved_by_participant_id === null ? (
                            <>
                              <span className="whitespace-nowrap rounded-full bg-[#FFF1EE] px-2.5 py-1 text-xs font-medium text-[#B83B26]">
                                ⚠️ Nog gezocht
                              </span>
                              {persoonlijkeToken && (
                                <button
                                  type="button"
                                  disabled={bezig}
                                  onClick={() => void reserveerItem(item.id)}
                                  className="min-h-8 whitespace-nowrap rounded-lg border border-[#B83B26] bg-white px-2.5 py-1 text-xs font-semibold text-[#B83B26] hover:bg-[#FFF4E6] disabled:opacity-50"
                                >
                                  🙋 Ik neem dit mee
                                </button>
                              )}
                            </>
                          ) : isVanMij ? (
                            <>
                              <span className="whitespace-nowrap rounded-full bg-[#FEF0C7] px-2.5 py-1 text-xs font-medium text-[#92400E]">
                                ★ Gereserveerd door jou (
                                {bord?.current_participant_name || "deelnemer"})
                              </span>
                              {persoonlijkeToken && (
                                <button
                                  type="button"
                                  disabled={bezig}
                                  onClick={() => beginBewerken(item)}
                                  className="min-h-8 rounded-lg border border-[#B83B26] bg-white px-2.5 py-1 text-xs font-semibold text-[#B83B26] hover:bg-[#FFF4E6] disabled:opacity-50"
                                >
                                  Wijzigen
                                </button>
                              )}
                            </>
                          ) : (
                            <>
                              <span className="whitespace-nowrap rounded-full bg-[#E2EBE5] px-2.5 py-1 text-xs font-medium text-[#2D5A27]">
                                ✓ Gereserveerd door{" "}
                                {item.reserved_by_name || "een deelnemer"}
                              </span>
                              {persoonlijkeToken && (
                                <button
                                  type="button"
                                  disabled={bezig}
                                  onClick={() => beginBewerken(item)}
                                  className="min-h-8 rounded-lg border border-line bg-white px-2.5 py-1 text-xs font-semibold text-foreground hover:bg-gray-50 disabled:opacity-50"
                                >
                                  Aanpassen
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </div>

                      {isBewerken && (
                        <form
                          onSubmit={(event) => void slaItemOp(event, item.id)}
                          className="mt-2 flex flex-col gap-2 sm:flex-row"
                        >
                          <input
                            className="min-h-9 min-w-0 flex-1 rounded-lg border border-line bg-white px-2.5 py-1.5 text-sm focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                            aria-label="Itemnaam aanpassen"
                            maxLength={200}
                            required
                            value={bewerkNaam}
                            disabled={bezig}
                            onChange={(event) =>
                              setBewerkNaam(event.target.value)
                            }
                          />
                          <select
                            className="min-h-9 rounded-lg border border-line bg-white px-2.5 py-1.5 text-sm"
                            aria-label="Categorie aanpassen"
                            value={bewerkCategorie}
                            disabled={bezig}
                            onChange={(event) => {
                              if (isCategorie(event.target.value)) {
                                setBewerkCategorie(event.target.value);
                              }
                            }}
                          >
                            {CATEGORIEEN.map((optie) => (
                              <option key={optie.value} value={optie.value}>
                                {optie.label}
                              </option>
                            ))}
                          </select>
                          <button
                            type="submit"
                            disabled={bezig || !bewerkNaam.trim()}
                            className="min-h-9 rounded-lg bg-[#B83B26] px-3 py-1.5 text-sm font-semibold text-white hover:bg-[#9E2A2B] disabled:opacity-50"
                          >
                            Opslaan
                          </button>
                          <button
                            type="button"
                            disabled={bezig}
                            onClick={() => setBewerkenItemId(null)}
                            className="min-h-9 rounded-lg border border-line bg-white px-3 py-1.5 text-sm text-foreground"
                          >
                            Annuleren
                          </button>
                          {isVanMij && (
                            <>
                              <button
                                type="button"
                                disabled={bezig}
                                onClick={() => void geefItemVrij(item.id)}
                                className="min-h-9 rounded-lg border border-[#B83B26] bg-white px-3 py-1.5 text-sm text-[#B83B26] disabled:opacity-50"
                              >
                                Reservering opheffen
                              </button>
                              <button
                                type="button"
                                disabled={bezig}
                                onClick={() => void verwijderItem(item.id)}
                                className="min-h-9 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-sm text-red-700 disabled:opacity-50"
                              >
                                Verwijderen
                              </button>
                            </>
                          )}
                        </form>
                      )}
                    </article>
                  );
                })}
              </div>
            </section>
          );
        })}
        {bord && items.length === 0 && !laden && (
          <p className="text-sm text-gray-600">
            Er zijn nog geen eten- of drinkitems toegevoegd.
          </p>
        )}
      </div>
    </section>
  );
}
