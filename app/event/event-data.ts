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
  gereserveerd: boolean;
};

export type PersoonlijkEvent = {
  eventNaam: string;
  mijnNaam: string;
  getrokkenNaam: string | null;
  mijnVerlanglijst: VerlanglijstItem[];
  getrokkenVerlanglijst: VerlanglijstItem[];
};

type DeelnemerUitRpc = Omit<Deelnemer, "verlanglijst"> & {
  verlanglijst: VerlanglijstItem[];
};

export type EventData = {
  id: string;
  slug: string;
  naam: string;
  isGetrokken: boolean;
  isBeheerder: boolean;
  deelnemers: Deelnemer[];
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isVerlanglijstItem(value: unknown): value is VerlanglijstItem {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.tekst === "string" &&
    typeof value.volgorde === "number" &&
    Number.isInteger(value.volgorde) &&
    typeof value.gereserveerd === "boolean"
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

function leesEventData(value: unknown): EventData {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    typeof value.slug !== "string" ||
    typeof value.naam !== "string" ||
    typeof value.is_getrokken !== "boolean" ||
    typeof value.is_beheerder !== "boolean" ||
    !Array.isArray(value.deelnemers) ||
    !value.deelnemers.every(isDeelnemer)
  ) {
    throw new Error("Supabase gaf ongeldige eventgegevens terug.");
  }

  return {
    id: value.id,
    slug: value.slug,
    naam: value.naam,
    isGetrokken: value.is_getrokken,
    isBeheerder: value.is_beheerder,
    deelnemers: value.deelnemers.map((deelnemer) => ({
      id: deelnemer.id,
      naam: deelnemer.naam,
      email: deelnemer.email,
      token: deelnemer.token,
      verlanglijst: deelnemer.verlanglijst,
    })),
  };
}

function leesPersoonlijkEvent(value: unknown): PersoonlijkEvent {
  if (
    !isRecord(value) ||
    typeof value.event_naam !== "string" ||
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

export async function maakGroep(
  slug: string,
  naam: string,
  eigenaarNaam: string,
  eigenaarEmail: string
): Promise<{ beheerToken: string; persoonlijkeToken: string }> {
  const { data, error } = await supabase.rpc("maak_groep_met_eigenaar", {
    p_slug: slug,
    p_naam: naam,
    p_eigenaar_naam: eigenaarNaam,
    p_eigenaar_email: eigenaarEmail,
  });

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
  beheerToken: string | null
): Promise<EventData | null> {
  const { data, error } = await supabase.rpc("bekijk_groep", {
    p_slug: slug,
    p_beheer_token: beheerToken,
  });

  if (error) {
    throw new Error(error.message);
  }
  return data === null ? null : leesEventData(data);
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
  gereserveerd: boolean
) {
  const { error } = await supabase.rpc("stel_reservering_in", {
    p_item_id: itemId,
    p_gereserveerd: gereserveerd,
  });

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

export async function trekLootjes(slug: string, beheerToken: string) {
  const { error } = await supabase.rpc("trek_lootjes", {
    p_slug: slug,
    p_beheer_token: beheerToken,
  });

  if (error) {
    throw new Error(error.message);
  }
}
