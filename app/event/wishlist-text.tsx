const urlPattern = /(https?:\/\/[^\s]+)/g;
const trailingPunctuation = /[.,!?;:)\]}]+$/;

export default function WishlistText({ text }: { text: string }) {
  const parts = text.split(urlPattern);

  return (
    <span className="whitespace-pre-wrap break-words">
      {parts.map((part, index) => {
        if (!/^https?:\/\//i.test(part)) {
          return <span key={index}>{part}</span>;
        }

        const punctuation = part.match(trailingPunctuation)?.[0] ?? "";
        const href = punctuation
          ? part.slice(0, -punctuation.length)
          : part;

        try {
          const parsedUrl = new URL(href);
          if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
            return <span key={index}>{part}</span>;
          }
        } catch {
          return <span key={index}>{part}</span>;
        }

        return (
          <span key={index}>
            <a
              href={href}
              target="_blank"
              rel="noreferrer"
              className="break-all font-semibold underline"
            >
              {href}
            </a>
            {punctuation}
          </span>
        );
      })}
    </span>
  );
}
