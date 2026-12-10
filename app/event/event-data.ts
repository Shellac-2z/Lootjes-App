import { useCallback, useSyncExternalStore } from "react";

export type Deelnemer = {
  id: string;
  token: string;
  naam: string;
  email: string;
};

export type Trekking = {
  deelnemerId: string;
  getrokkenId: string;
};

export type EventData = {
  naam: string;
  deelnemers: Deelnemer[];
  trekking: Trekking[];
};

export function eventNaamUitId(eventId: string) {
  const slug = eventId.replace(/-[a-z0-9]{6}$/i, "");
  const naam = slug
    .split("-")
    .filter(Boolean)
    .map((woord) => woord.charAt(0).toUpperCase() + woord.slice(1))
    .join(" ");

  return naam || "Event";
}

export function maakDeelnemer(naam: string, email: string): Deelnemer {
  return {
    id: crypto.randomUUID(),
    token: crypto.randomUUID(),
    naam,
    email,
  };
}

export function maakTrekking(deelnemers: Deelnemer[]): Trekking[] {
  const volgorde = deelnemers.map((_, index) => index);

  for (let index = volgorde.length - 1; index > 0; index--) {
    const willekeurigeIndex = Math.floor(Math.random() * index);
    [volgorde[index], volgorde[willekeurigeIndex]] = [
      volgorde[willekeurigeIndex],
      volgorde[index],
    ];
  }

  return deelnemers.map((deelnemer, index) => ({
    deelnemerId: deelnemer.id,
    getrokkenId: deelnemers[volgorde[index]].id,
  }));
}

const listeners = new Set<() => void>();

export function eventStorageKey(eventId: string) {
  return `lootjes-event:${eventId}`;
}

function abonneer(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);

  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

export function useRuweEventData(eventId: string) {
  const leesSnapshot = useCallback(
    () => window.localStorage.getItem(eventStorageKey(eventId)),
    [eventId]
  );

  return useSyncExternalStore(abonneer, leesSnapshot, () => null);
}

export function bewaarEventData(eventId: string, data: EventData) {
  window.localStorage.setItem(eventStorageKey(eventId), JSON.stringify(data));
  listeners.forEach((listener) => listener());
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isDeelnemer(value: unknown): value is Deelnemer {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.token === "string" &&
    typeof value.naam === "string" &&
    typeof value.email === "string"
  );
}

function isTrekking(value: unknown): value is Trekking {
  return (
    isRecord(value) &&
    typeof value.deelnemerId === "string" &&
    typeof value.getrokkenId === "string"
  );
}

export function leesEventData(raw: string | null): EventData {
  if (raw === null) {
    return { naam: "", deelnemers: [], trekking: [] };
  }

  const data: unknown = JSON.parse(raw);
  if (
    !isRecord(data) ||
    (data.naam !== undefined && typeof data.naam !== "string") ||
    !Array.isArray(data.deelnemers) ||
    !data.deelnemers.every(isDeelnemer) ||
    !Array.isArray(data.trekking) ||
    !data.trekking.every(isTrekking)
  ) {
    throw new Error("Ongeldige opgeslagen eventgegevens.");
  }

  return {
    naam: typeof data.naam === "string" ? data.naam : "",
    deelnemers: data.deelnemers,
    trekking: data.trekking,
  };
}
