import { Suspense } from "react";
import LootjeResultaat from "./lootje-resultaat";

export default function LootjePagina({
  params,
}: PageProps<"/lootje/[token]">) {
  return (
    <Suspense
      fallback={
        <main className="mx-auto min-h-screen w-full max-w-3xl p-4 text-foreground sm:p-8">
          <section className="rounded-2xl border border-line bg-surface p-4 shadow-sm sm:p-6">
            <h1 className="text-3xl font-bold sm:text-4xl">Jouw lootje</h1>
            <p className="mt-4" role="status">Je lootje wordt opgehaald...</p>
          </section>
        </main>
      }
    >
      <LootjePaginaInhoud params={params} />
    </Suspense>
  );
}

async function LootjePaginaInhoud({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;

  return <LootjeResultaat key={token} token={token} />;
}
