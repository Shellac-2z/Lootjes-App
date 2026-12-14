import { Suspense } from "react";
import PersoonlijkeUitslagClient from "./persoonlijke-uitslag-client";

export default function PersoonlijkeUitslagPagina({
  params,
}: PageProps<"/event/[id]/[token]">) {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen p-4 text-foreground sm:p-8">
          <p className="mx-auto max-w-3xl rounded-2xl border border-line bg-surface p-4 shadow-sm">
            Uitslag laden...
          </p>
        </main>
      }
    >
      <PersoonlijkeUitslagPaginaInhoud params={params} />
    </Suspense>
  );
}

async function PersoonlijkeUitslagPaginaInhoud({
  params,
}: {
  params: Promise<{ id: string; token: string }>;
}) {
  const { id, token } = await params;

  return <PersoonlijkeUitslagClient eventId={id} token={token} />;
}
