import Link from "next/link";

export default function OntbrekendeTokenPagina() {
  return (
    <main className="mx-auto w-full max-w-3xl p-4 sm:p-8">
      <h1 className="text-3xl font-bold sm:text-4xl">Jouw lootje</h1>
      <p className="mt-4" role="alert">
        Deze link mist de persoonlijke token. Open de volledige link die je
        hebt ontvangen.
      </p>
      <Link
        href="/"
        className="mt-6 inline-flex min-h-11 items-center py-2 text-blue-700 underline"
      >
        Terug naar start
      </Link>
    </main>
  );
}
