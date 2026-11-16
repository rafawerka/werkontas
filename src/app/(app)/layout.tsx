import { BottomNav } from "@/components/BottomNav";

export const dynamic = "force-dynamic";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <main
        className="pb-nav mx-auto w-full max-w-lg px-4"
        style={{ paddingTop: "calc(0.75rem + env(safe-area-inset-top))" }}
      >
        {children}
      </main>
      <BottomNav />
    </>
  );
}
