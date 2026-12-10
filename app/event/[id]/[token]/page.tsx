import { Suspense } from "react";
import PersoonlijkeUitslagClient from "./persoonlijke-uitslag-client";

export default function PersoonlijkeUitslagPagina({
  params,
}: PageProps<"/event/[id]/[token]">) {
  return (
    <Suspense fallback={<main className="p-8">Uitslag laden...</main>}>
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
