import { AppHeader } from "@/components/AppHeader";
import { BottomNav, MoneyNav } from "@/components/BottomNav";
import { CategoriesProvider } from "@/components/CategoriesProvider";
import { getCategories } from "@/lib/category-store";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <CategoriesProvider value={await getCategories()}>
      <AppHeader />
      <MoneyNav />
      <main
        className="pb-nav mx-auto w-full max-w-lg px-4 sm:max-w-2xl sm:px-6"
        style={{ paddingTop: "1rem" }}
      >
        {children}
      </main>
      <BottomNav />
    </CategoriesProvider>
  );
}
