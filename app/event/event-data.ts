import { supabase } from "@/lib/supabaseClient";

export type LokaleDeelnemer = {
  id: string;
  token: string;
  naam: string;
  email: string;
};

export type LokaleTrekking = {
  deelnemerId: string;
  getrokkenId: string;
};

export type LokaalEventData = {
  naam: string;
  deelnemers: LokaleDeelnemer[];
  trekking: LokaleTrekking[];
};

export type Deelnemer = {
  id: string;
  token: string | null;
  naam: string;
  email: string | null;
  verlanglijst: VerlanglijstItem[];
};

export type VerlanglijstItem = {
  id: string;
  tekst: string;
  volgorde: number;
  gereserveerd: boolean | null;
};

export type KinderVerlanglijstItem = VerlanglijstItem & {
  magBewerken: boolean;
  magVerwijderen: boolean;
};

export type KindVerlanglijst = {
  id: string;
  naam: string;
  magBeheren: boolean;
  verlanglijst: KinderVerlanglijstItem[];
};

export type PersoonlijkEvent = {
  eventNaam: string;
  eventDatum: string | null;
  cadeauBudget: number | null;
  mijnNaam: string;
  getrokkenNaam: string | null;
  mijnVerlanglijst: VerlanglijstItem[];
  getrokkenVerlanglijst: VerlanglijstItem[];
};

type DeelnemerUitRpc = Omit<Deelnemer, "verlanglijst"> & {
  verlanglijst: VerlanglijstItem[];
};

type KinderVerlanglijstItemUitRpc = VerlanglijstItem & {
  mag_bewerken: boolean;
  mag_verwijderen: boolean;
};

type KindVerlanglijstUitRpc = {
  id: string;
  naam: string;
  mag_beheren: boolean;
  verlanglijst: KinderVerlanglijstItemUitRpc[];
};

export type EventData = {
  id: string;
  slug: string;
  naam: string;
  eventDatum: string | null;
  locatie: string | null;
  cadeauBudget: number | null;
  isGetrokken: boolean;
  isBeheerder: boolean;
  organisatorIngesteld: boolean;
  reserveringenZichtbaar: boolean;
  deelnemers: Deelnemer[];
  kinderen: KindVerlanglijst[];
};

export function eventNaamUitId(eventId: string) {
  const slug = eventId.replace(/-[a-z0-9]{6,8}$/i, "");
  const naam = slug
    .split("-")
    .filter(Boolean)
    .map((woord) => woord.charAt(0).toUpperCase() + woord.slice(1))
    .join(" ");

  return naam || "Event";
}

export function eventStorageKey(eventId: string) {
  return `lootjes-event:${eventId}`;
}

export function beheerTokenStorageKey(eventId: string) {
  return `lootjes-beheer:${eventId}`;
}

export function persoonlijkeTokenStorageKey(eventId: string) {
  return `lootjes-persoonlijk:${eventId}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isEventDatum(value: unknown): value is string | null {
  return value === null ||
    (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value));
}

function isEventLocatie(value: unknown): value is string | null {
  return value === null ||
    (typeof value === "string" && value.length <= 200);
}

function isCadeauBudget(value: unknown): value is number | null {
  return (
    value === null ||
    (typeof value === "number" && Number.isFinite(value) && value >= 0)
  );
}

function isVerlanglijstItem(value: unknown): value is VerlanglijstItem {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.tekst === "string" &&
    typeof value.volgorde === "number" &&
    Number.isInteger(value.volgorde) &&
    (typeof value.gereserveerd === "boolean" || value.gereserveerd === null)
  );
}

function isVerlanglijst(value: unknown): value is VerlanglijstItem[] {
  return Array.isArray(value) && value.every(isVerlanglijstItem);
}

function isLokaleDeelnemer(value: unknown): value is LokaleDeelnemer {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.token === "string" &&
    typeof value.naam === "string" &&
    typeof value.email === "string"
  );
}

function isLokaleTrekking(value: unknown): value is LokaleTrekking {
  return (
    isRecord(value) &&
    typeof value.deelnemerId === "string" &&
    typeof value.getrokkenId === "string"
  );
}

export function leesLokaalEventData(raw: string | null): LokaalEventData | null {
  if (raw === null) {
    return null;
  }

  const data: unknown = JSON.parse(raw);
  if (
    !isRecord(data) ||
    (data.naam !== undefined && typeof data.naam !== "string") ||
    !Array.isArray(data.deelnemers) ||
    !data.deelnemers.every(isLokaleDeelnemer) ||
    !Array.isArray(data.trekking) ||
    !data.trekking.every(isLokaleTrekking)
  ) {
    throw new Error("Ongeldige lokaal opgeslagen eventgegevens.");
  }

  return {
    naam: typeof data.naam === "string" ? data.naam : "",
    deelnemers: data.deelnemers,
    trekking: data.trekking,
  };
}

function isDeelnemer(value: unknown): value is DeelnemerUitRpc {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    (typeof value.token === "string" || value.token === null) &&
    typeof value.naam === "string" &&
    (typeof value.email === "string" || value.email === null) &&
    isVerlanglijst(value.verlanglijst)
  );
}

function isKindVerlanglijstItem(
  value: unknown
): value is KinderVerlanglijstItemUitRpc {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.tekst === "string" &&
    typeof value.volgorde === "number" &&
    Number.isInteger(value.volgorde) &&
    (typeof value.gereserveerd === "boolean" ||
      value.gereserveerd === null) &&
    typeof value.mag_bewerken === "boolean" &&
    typeof value.mag_verwijderen === "boolean"
  );
}

function isKindVerlanglijst(value: unknown): value is KindVerlanglijstUitRpc {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.naam === "string" &&
    typeof value.mag_beheren === "boolean" &&
    Array.isArray(value.verlanglijst) &&
    value.verlanglijst.every(isKindVerlanglijstItem)
  );
}

function leesEventData(value: unknown): EventData {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    typeof value.slug !== "string" ||
    typeof value.naam !== "string" ||
    !isEventDatum(value.event_datum) ||
    !isEventLocatie(value.event_locatie) ||
    !isCadeauBudget(value.cadeau_budget) ||
    typeof value.is_getrokken !== "boolean" ||
    typeof value.is_beheerder !== "boolean" ||
    typeof value.organisator_ingesteld !== "boolean" ||
    typeof value.reserveringen_zichtbaar !== "boolean" ||
    !Array.isArray(value.deelnemers) ||
    !value.deelnemers.every(isDeelnemer) ||
    !Array.isArray(value.kinderen) ||
    !value.kinderen.every(isKindVerlanglijst)
  ) {
    throw new Error("Supabase gaf ongeldige eventgegevens terug.");
  }

  return {
    id: value.id,
    slug: value.slug,
    naam: value.naam,
    eventDatum: value.event_datum,
    locatie: value.event_locatie,
    cadeauBudget: value.cadeau_budget,
    isGetrokken: value.is_getrokken,
    isBeheerder: value.is_beheerder,
    organisatorIngesteld: value.organisator_ingesteld,
    reserveringenZichtbaar: value.reserveringen_zichtbaar,
    deelnemers: value.deelnemers.map((deelnemer) => ({
      id: deelnemer.id,
      naam: deelnemer.naam,
      email: deelnemer.email,
      token: deelnemer.token,
      verlanglijst: deelnemer.verlanglijst,
    })),
    kinderen: value.kinderen.map((kind) => ({
      id: kind.id,
      naam: kind.naam,
      magBeheren: kind.mag_beheren,
      verlanglijst: kind.verlanglijst.map((item) => ({
        id: item.id,
        tekst: item.tekst,
        volgorde: item.volgorde,
        gereserveerd: item.gereserveerd,
        magBewerken: item.mag_bewerken,
        magVerwijderen: item.mag_verwijderen,
      })),
    })),
  };
}

function leesPersoonlijkEvent(value: unknown): PersoonlijkEvent {
  if (
    !isRecord(value) ||
    typeof value.event_naam !== "string" ||
    !isEventDatum(value.event_datum) ||
    !isCadeauBudget(value.cadeau_budget) ||
    typeof value.mijn_naam !== "string" ||
    (typeof value.getrokken_naam !== "string" &&
      value.getrokken_naam !== null) ||
    !isVerlanglijst(value.mijn_verlanglijst) ||
    !isVerlanglijst(value.getrokken_verlanglijst)
  ) {
    throw new Error("Supabase gaf ongeldige persoonlijke eventgegevens terug.");
  }

  return {
    eventNaam: value.event_naam,
    eventDatum: value.event_datum,
    cadeauBudget: value.cadeau_budget,
    mijnNaam: value.mijn_naam,
    getrokkenNaam: value.getrokken_naam,
    mijnVerlanglijst: value.mijn_verlanglijst,
    getrokkenVerlanglijst: value.getrokken_verlanglijst,
  };
}

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string | null): value is string {
  return value !== null && uuidPattern.test(value);
}

export function formatteerEventDatum(eventDatum: string | null) {
  if (!eventDatum) {
    return null;
  }

  const [jaar, maand, dag] = eventDatum.split("-").map(Number);
  return new Intl.DateTimeFormat("nl-NL", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(jaar, maand - 1, dag));
}

export function formatteerCadeauBudget(cadeauBudget: number | null) {
  if (cadeauBudget === null) {
    return null;
  }

  return new Intl.NumberFormat("nl-NL", {
    style: "currency",
    currency: "EUR",
  }).format(cadeauBudget);
}

export async function maakGroep(
  slug: string,
  naam: string,
  eigenaarNaam: string,
  eigenaarEmail: string,
  eventDatum: string | null,
  cadeauBudget: number | null,
  locatie: string | null
): Promise<{ beheerToken: string; persoonlijkeToken: string }> {
  const { data, error } = await supabase.rpc(
    "maak_groep_met_eigenaar_en_metadata_locatie",
    {
      p_slug: slug,
      p_naam: naam,
      p_eigenaar_naam: eigenaarNaam,
      p_eigenaar_email: eigenaarEmail,
      p_event_datum: eventDatum,
      p_cadeau_budget: cadeauBudget,
      p_event_locatie: locatie,
    }
  );

  if (error) {
    throw new Error(error.message);
  }
  if (
    !isRecord(data) ||
    typeof data.beheer_token !== "string" ||
    !uuidPattern.test(data.beheer_token) ||
    typeof data.persoonlijke_token !== "string" ||
    !uuidPattern.test(data.persoonlijke_token)
  ) {
    throw new Error("Supabase gaf ongeldige eigenaarstokens terug.");
  }

  return {
    beheerToken: data.beheer_token,
    persoonlijkeToken: data.persoonlijke_token,
  };
}

export async function haalEventOp(
  slug: string,
  beheerToken: string | null,
  persoonlijkeToken: string | null
): Promise<EventData | null> {
  const [
    { data, error },
    { data: metadata, error: metadataError },
  ] = await Promise.all([
    supabase.rpc("bekijk_groep_voor_deelnemer", {
      p_slug: slug,
      p_beheer_token: beheerToken,
      p_deelnemer_token: persoonlijkeToken,
    }),
    supabase.rpc("bekijk_event_metadata", { p_slug: slug }),
  ]);

  if (error) {
    throw new Error(error.message);
  }
  if (metadataError) {
    throw new Error(metadataError.message);
  }
  if (data === null) {
    return null;
  }
  if (
    !isRecord(metadata) ||
    !isEventDatum(metadata.event_datum) ||
    !isEventLocatie(metadata.locatie) ||
    !isCadeauBudget(metadata.cadeau_budget)
  ) {
    throw new Error("Supabase gaf ongeldige eventmetadata terug.");
  }
  return leesEventData({
    ...data,
    event_datum: metadata.event_datum,
    event_locatie: metadata.locatie,
    cadeau_budget: metadata.cadeau_budget,
  });
}

export async function haalEigenDeelnemerNaamOp(
  slug: string,
  token: string
): Promise<string | null> {
  const { data, error } = await supabase.rpc(
    "bekijk_event_deelnemer_naam",
    {
      p_slug: slug,
      p_token: token,
    }
  );

  if (error) {
    throw new Error(error.message);
  }
  if (data === null) {
    return null;
  }
  if (typeof data !== "string" || !data.trim()) {
    throw new Error("Supabase gaf een ongeldige deelnemersnaam terug.");
  }

  return data;
}

export async function haalPersoonlijkEventOp(
  token: string
): Promise<PersoonlijkEvent | null> {
  const { data, error } = await supabase.rpc("bekijk_persoonlijk_event", {
    p_token: token,
  });

  if (error) {
    throw new Error(error.message);
  }
  return data === null ? null : leesPersoonlijkEvent(data);
}

export async function slaVerlanglijstOp(
  token: string,
  items: VerlanglijstItem[]
) {
  const { error } = await supabase.rpc("opslaan_verlanglijst", {
    p_token: token,
    p_items: items.map((item, volgorde) => ({
      id: item.id,
      tekst: item.tekst,
      volgorde,
    })),
  });

  if (error) {
    throw new Error(error.message);
  }
}
export async function stelReserveringIn(
  itemId: string,
  gereserveerd: boolean,
  persoonlijkeToken: string
) {
  const { error } = await supabase.rpc("stel_reservering_in_met_token", {
    p_item_id: itemId,
    p_gereserveerd: gereserveerd,
    p_deelnemer_token: persoonlijkeToken,
  });

  if (error) {
    throw new Error(error.message);
  }
}

export async function voegKindToe(
  slug: string,
  persoonlijkeToken: string,
  naam: string
): Promise<string> {
  const { data, error } = await supabase.rpc("voeg_kind_toe", {
    p_slug: slug,
    p_deelnemer_token: persoonlijkeToken,
    p_naam: naam,
  });

  if (error) {
    throw new Error(error.message);
  }
  if (typeof data !== "string" || !uuidPattern.test(data)) {
    throw new Error("Supabase gaf geen geldig kind-id terug.");
  }

  return data;
}

export async function verwijderKind(
  kindId: string,
  persoonlijkeToken: string
) {
  const { error } = await supabase.rpc("verwijder_kind", {
    p_kind_id: kindId,
    p_deelnemer_token: persoonlijkeToken,
  });

  if (error) {
    throw new Error(error.message);
  }
}

export async function voegKindItemToe(
  kindId: string,
  persoonlijkeToken: string,
  tekst: string
): Promise<string> {
  const { data, error } = await supabase.rpc("voeg_kind_item_toe", {
    p_kind_id: kindId,
    p_deelnemer_token: persoonlijkeToken,
    p_tekst: tekst,
  });

  if (error) {
    throw new Error(error.message);
  }
  if (typeof data !== "string" || !uuidPattern.test(data)) {
    throw new Error("Supabase gaf geen geldig verlanglijstitem-id terug.");
  }

  return data;
}

export async function wijzigKindItem(
  itemId: string,
  persoonlijkeToken: string,
  tekst: string
) {
  const { error } = await supabase.rpc("wijzig_kind_item", {
    p_item_id: itemId,
    p_deelnemer_token: persoonlijkeToken,
    p_tekst: tekst,
  });

  if (error) {
    throw new Error(error.message);
  }
}

export async function verwijderKindItem(
  itemId: string,
  persoonlijkeToken: string
) {
  const { error } = await supabase.rpc("verwijder_kind_item", {
    p_item_id: itemId,
    p_deelnemer_token: persoonlijkeToken,
  });

  if (error) {
    throw new Error(error.message);
  }
}

export async function stelKinderReserveringIn(
  itemId: string,
  gereserveerd: boolean,
  persoonlijkeToken: string
) {
  const { error } = await supabase.rpc(
    "stel_kinder_reservering_in_met_token",
    {
      p_item_id: itemId,
      p_gereserveerd: gereserveerd,
      p_deelnemer_token: persoonlijkeToken,
    }
  );

  if (error) {
    throw new Error(error.message);
  }
}

export async function importeerLokaalEvent(
  slug: string,
  naam: string,
  deelnemers: LokaleDeelnemer[]
): Promise<string> {
  const { data, error } = await supabase.rpc("importeer_groep", {
    p_slug: slug,
    p_naam: naam,
    p_deelnemers: deelnemers,
  });

  if (error) {
    throw new Error(error.message);
  }
  if (typeof data !== "string" || !uuidPattern.test(data)) {
    throw new Error("Supabase gaf geen geldige beheertoken terug.");
  }

  return data;
}

export async function registreerDeelnemer(
  slug: string,
  naam: string,
  email: string
): Promise<string> {
  const { data, error } = await supabase.rpc("registreer_deelnemer", {
    p_slug: slug,
    p_naam: naam,
    p_email: email,
  });

  if (error) {
    throw new Error(error.message);
  }
  if (typeof data !== "string" || !uuidPattern.test(data)) {
    throw new Error("Supabase gaf geen geldige persoonlijke token terug.");
  }

  return data;
}

export async function verwijderDeelnemer(
  slug: string,
  beheerToken: string,
  deelnemerId: string
) {
  const { error } = await supabase.rpc("verwijder_deelnemer", {
    p_slug: slug,
    p_beheer_token: beheerToken,
    p_deelnemer_id: deelnemerId,
  });

  if (error) {
    throw new Error(error.message);
  }
}

export async function stelEventOrganisatorIn(
  slug: string,
  beheerToken: string,
  deelnemerId: string
) {
  const { error } = await supabase.rpc("stel_event_organisator_in", {
    p_slug: slug,
    p_beheer_token: beheerToken,
    p_deelnemer_id: deelnemerId,
  });

  if (error) {
    throw new Error(error.message);
  }
}

export async function trekLootjes(
  slug: string,
  beheerToken: string | null,
  persoonlijkeToken: string | null
) {
  if (beheerToken) {
    const { error } = await supabase.rpc("trek_lootjes", {
      p_slug: slug,
      p_beheer_token: beheerToken,
    });

    if (error) {
      throw new Error(error.message);
    }
    return;
  }

  if (!persoonlijkeToken) {
    throw new Error("Organisatortoegang is vereist om lootjes te trekken.");
  }

  const { error } = await supabase.rpc("trek_lootjes_als_organisator", {
    p_slug: slug,
    p_deelnemer_token: persoonlijkeToken,
  });

  if (error) {
    throw new Error(error.message);
  }
}
