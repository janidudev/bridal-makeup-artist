import type { Metadata } from "next";
import { QuoteReview } from "@/features/public/quote-review";
export const metadata: Metadata = {
  title: "Private wedding quote",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};
export default async function QuotePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return <QuoteReview token={(await params).token} />;
}
