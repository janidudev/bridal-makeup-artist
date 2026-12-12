import Link from "next/link";
import { Button } from "@/components/ui/button";
export default function NotFound() {
  return (
    <main className="mx-auto mt-14 max-w-sm stack px-4">
      <h1 className="text-2xl font-semibold">Page not found</h1>
      <p>The page you requested is unavailable.</p>
      <Button asChild className="justify-self-start">
        <Link href="/">Back to the website</Link>
      </Button>
    </main>
  );
}
