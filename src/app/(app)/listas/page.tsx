import { ListsView } from "@/components/Lists";
import { getLists } from "@/lib/life-queries";

export default async function ListsPage() {
  return (
    <div className="space-y-4">
      <h1 className="page-title px-1">Listas</h1>
      <ListsView lists={await getLists()} />
    </div>
  );
}
