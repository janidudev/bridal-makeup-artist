/* Email clients need a standard image element with an absolute source URL. */
/* eslint-disable @next/next/no-img-element */
import { render } from "@react-email/render";

export type EmailContent = {
  heading?: string;
  preheader?: string;
  status?: string;
  greeting?: string;
  message?: string;
  facts?: { label: string; value: string }[];
  items?: { name: string; quantity: number; rate?: string; total?: string }[];
  amounts?: { label: string; value: string }[];
  next?: string;
  artist?: string;
  phone?: string;
  email?: string;
  locale?: string;
  logo?: string;
  accent?: string;
  website?: string;
  role?: "customer" | "owner";
};

export type EmailAction = { href: string; label: string };
const burgundy = "#80364b";
const separator = "#e3d6d2";

export function safeEmailUrl(value?: string) {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    if (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
    )
      return url.href;
  } catch {
    return undefined;
  }
}

function Rows({ rows }: { rows?: EmailContent["facts"] }) {
  if (!rows?.length) return null;
  return (
    <table
      style={{ width: "100%", borderCollapse: "collapse", margin: "18px 0" }}
    >
      <tbody>
        {rows.map(({ label, value }, index) => (
          <tr key={index}>
            <th
              scope="row"
              style={{
                width: "36%",
                padding: "9px 10px 9px 0",
                borderBottom: "1px solid " + separator,
                textAlign: "left",
                fontSize: 13,
                color: "#625555",
                fontWeight: 400,
              }}
            >
              {label}
            </th>
            <td
              style={{
                padding: "9px 0",
                borderBottom: "1px solid " + separator,
                overflowWrap: "anywhere",
                fontSize: 14,
              }}
            >
              {value}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function studioEmailHtml(
  business: string,
  text: string,
  action?: EmailAction,
  content?: EmailContent,
) {
  const accent = /^#[0-9a-f]{6}$/i.test(content?.accent ?? "")
    ? content!.accent
    : burgundy;
  const logo = safeEmailUrl(content?.logo);
  const website = safeEmailUrl(content?.website);
  const href = safeEmailUrl(action?.href);
  const owner = content?.role === "owner";
  return render(
    <html lang={content?.locale || "en-AU"}>
      <body
        style={{
          margin: 0,
          backgroundColor: "#f3efeb",
          color: "#242020",
          fontFamily: "Arial, Helvetica, sans-serif",
        }}
      >
        {content?.preheader && (
          <div
            style={{
              display: "none",
              maxHeight: 0,
              maxWidth: 0,
              overflow: "hidden",
              opacity: 0,
            }}
          >
            {content.preheader}
          </div>
        )}
        <table
          role="presentation"
          width="100%"
          cellSpacing="0"
          cellPadding="0"
          style={{ backgroundColor: "#f3efeb" }}
        >
          <tbody>
            <tr>
              <td align="center" style={{ padding: "20px 12px" }}>
                <table
                  role="presentation"
                  width="100%"
                  cellSpacing="0"
                  cellPadding="0"
                  style={{
                    maxWidth: 620,
                    backgroundColor: "#fff",
                    border: "1px solid " + separator,
                  }}
                >
                  <tbody>
                    <tr>
                      <td
                        style={{
                          padding: "24px 24px 19px",
                          borderTop: "4px solid " + accent,
                          borderBottom: "1px solid " + separator,
                        }}
                      >
                        {logo && (
                          <img
                            src={logo}
                            alt=""
                            width="48"
                            height="48"
                            style={{
                              display: "block",
                              marginBottom: 10,
                              objectFit: "contain",
                            }}
                          />
                        )}
                        <p
                          style={{
                            margin: 0,
                            fontFamily: "Georgia, Times New Roman, serif",
                            fontSize: 22,
                          }}
                        >
                          {business}
                        </p>
                      </td>
                    </tr>
                    <tr>
                      <td
                        style={{
                          padding: "24px",
                          fontSize: 16,
                          lineHeight: 1.55,
                          overflowWrap: "anywhere",
                        }}
                      >
                        {content?.status && (
                          <p
                            style={{
                              margin: "0 0 8px",
                              fontSize: 12,
                              letterSpacing: "0.09em",
                              textTransform: "uppercase",
                              color: burgundy,
                            }}
                          >
                            {content.status}
                          </p>
                        )}
                        <h1
                          style={{
                            margin: "0 0 16px",
                            fontFamily: owner
                              ? "Arial, Helvetica, sans-serif"
                              : "Georgia, Times New Roman, serif",
                            fontSize: owner ? 25 : 34,
                            lineHeight: 1.15,
                            fontWeight: 400,
                          }}
                        >
                          {content?.heading || business}
                        </h1>
                        {content ? (
                          <>
                            {content.greeting && <p>{content.greeting}</p>}
                            {content.message && (
                              <p style={{ whiteSpace: "pre-line" }}>
                                {content.message}
                              </p>
                            )}
                            <Rows rows={content.facts} />
                            {content.items?.length ? (
                              <table
                                style={{
                                  width: "100%",
                                  borderCollapse: "collapse",
                                  fontSize: 14,
                                }}
                              >
                                <thead>
                                  <tr>
                                    <th
                                      scope="col"
                                      style={{
                                        textAlign: "left",
                                        padding: "6px 5px",
                                        borderBottom: "1px solid " + separator,
                                      }}
                                    >
                                      Service or charge
                                    </th>
                                    <th
                                      scope="col"
                                      style={{
                                        textAlign: "right",
                                        padding: "6px 5px",
                                        borderBottom: "1px solid " + separator,
                                      }}
                                    >
                                      Qty
                                    </th>
                                    <th
                                      scope="col"
                                      style={{
                                        textAlign: "right",
                                        padding: "6px 5px",
                                        borderBottom: "1px solid " + separator,
                                      }}
                                    >
                                      Amount
                                    </th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {content.items.map((item, index) => (
                                    <tr key={index}>
                                      <td
                                        style={{
                                          padding: "8px 5px",
                                          borderBottom:
                                            "1px solid " + separator,
                                        }}
                                      >
                                        {item.name}
                                        {item.rate && (
                                          <>
                                            <br />
                                            <span
                                              style={{
                                                color: "#625555",
                                                fontSize: 12,
                                              }}
                                            >
                                              {item.rate} each
                                            </span>
                                          </>
                                        )}
                                      </td>
                                      <td
                                        style={{
                                          padding: "8px 5px",
                                          textAlign: "right",
                                          borderBottom:
                                            "1px solid " + separator,
                                        }}
                                      >
                                        {item.quantity}
                                      </td>
                                      <td
                                        style={{
                                          padding: "8px 5px",
                                          textAlign: "right",
                                          borderBottom:
                                            "1px solid " + separator,
                                        }}
                                      >
                                        {item.total ?? ""}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            ) : null}
                            <Rows rows={content.amounts} />
                            {content.next && (
                              <p style={{ whiteSpace: "pre-line" }}>
                                {content.next}
                              </p>
                            )}
                          </>
                        ) : (
                          text.split("\n\n").map((paragraph, index) => (
                            <p
                              key={index}
                              style={{
                                margin: "0 0 16px",
                                whiteSpace: "pre-line",
                              }}
                            >
                              {paragraph}
                            </p>
                          ))
                        )}
                        {action && href && (
                          <table
                            role="presentation"
                            cellSpacing="0"
                            cellPadding="0"
                            style={{ margin: "21px 0 6px" }}
                          >
                            <tbody>
                              <tr>
                                <td
                                  style={{
                                    backgroundColor: burgundy,
                                    borderRadius: 4,
                                  }}
                                >
                                  <a
                                    href={href}
                                    style={{
                                      display: "inline-block",
                                      padding: "13px 19px",
                                      color: "#fff",
                                      fontWeight: 600,
                                      textDecoration: "none",
                                    }}
                                  >
                                    {action.label}
                                  </a>
                                </td>
                              </tr>
                            </tbody>
                          </table>
                        )}
                        {!owner && content?.artist && (
                          <p style={{ margin: "25px 0 0" }}>
                            Warmly,
                            <br />
                            <strong>{content.artist}</strong>
                          </p>
                        )}
                      </td>
                    </tr>
                    {(content?.email || content?.phone || website) && (
                      <tr>
                        <td
                          style={{
                            padding: "16px 24px",
                            backgroundColor: "#faf7f4",
                            borderTop: "1px solid " + separator,
                            fontSize: 13,
                            lineHeight: 1.7,
                          }}
                        >
                          {content?.email && (
                            <a
                              style={{ color: burgundy }}
                              href={"mailto:" + content.email}
                            >
                              {content.email}
                            </a>
                          )}
                          {content?.phone && (
                            <>
                              <br />
                              {content.phone}
                            </>
                          )}
                          {website && (
                            <>
                              <br />
                              <a style={{ color: burgundy }} href={website}>
                                Visit the studio website
                              </a>
                            </>
                          )}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </td>
            </tr>
          </tbody>
        </table>
      </body>
    </html>,
  );
}
