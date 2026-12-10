import { Suspense } from "react";
import EventClient from "./event-client";

export default function EventPagina({
  params,
}: PageProps<"/event/[id]">) {
  return (
    <Suspense fallback={<main className="p-8">Event laden...</main>}>
      <EventPaginaInhoud params={params} />
    </Suspense>
  );
}

async function EventPaginaInhoud({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return <EventClient eventId={id} />;
}