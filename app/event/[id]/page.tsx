import { Suspense } from "react";
import EventClient from "./event-client";

export default function EventPagina({
  params,
}: PageProps<"/event/[id]">) {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen p-4 text-foreground sm:p-8">
          <p className="mx-auto max-w-4xl rounded-2xl border border-line bg-surface p-4 shadow-sm">
            Event laden...
          </p>
        </main>
      }
    >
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