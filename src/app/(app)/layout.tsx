import { AppHeader } from "@/components/AppHeader";
import { BottomNav } from "@/components/BottomNav";

export const dynamic = "force-dynamic";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <AppHeader />
      <main
        className="pb-nav mx-auto w-full max-w-lg px-4 sm:max-w-2xl sm:px-6"
        style={{ paddingTop: "1rem" }}
      >
        {children}
      </main>
      <BottomNav />
    </>
  );
}
