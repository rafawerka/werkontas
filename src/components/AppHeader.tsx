import Link from "next/link";
import { ThemeToggle } from "./ThemeToggle";

export function Wordmark({ className = "" }: { className?: string }) {
  return <span className={`font-pixel leading-none text-brand uppercase ${className}`}>werkontas</span>;
}

export function AppHeader() {
  return (
    <header
      className="sticky top-0 z-30 border-b border-border bg-surface/90 backdrop-blur-md"
      style={{ paddingTop: "env(safe-area-inset-top)" }}
    >
      <div className="mx-auto flex h-16 w-full max-w-lg items-center justify-between px-4 sm:max-w-2xl sm:px-6">
        <Link href="/" aria-label="werkontas, ir para o início" className="rounded-sm">
          <Wordmark className="text-[1.375rem]" />
        </Link>
        <ThemeToggle />
      </div>
    </header>
  );
}
