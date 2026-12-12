import { render } from "@react-email/render";

export function studioEmailHtml(
  business: string,
  text: string,
  action?: { href: string; label: string },
) {
  return render(
    <html lang="en-AU">
      <body
        style={{
          background: "#f4f6f3",
          color: "#18332b",
          fontFamily: "Arial, sans-serif",
          margin: 0,
          padding: 24,
        }}
      >
        <div
          style={{
            background: "white",
            maxWidth: 560,
            margin: "auto",
            padding: 24,
            borderRadius: 12,
          }}
        >
          <h1 style={{ fontSize: 22 }}>{business}</h1>
          {text.split("\n\n").map((paragraph, index) => (
            <p
              key={index}
              style={{ margin: "0 0 16px", whiteSpace: "pre-line" }}
            >
              {paragraph}
            </p>
          ))}
          {action && (
            <a href={action.href} style={{ color: "#1c563f" }}>
              {action.label}
            </a>
          )}
        </div>
      </body>
    </html>,
  );
}
