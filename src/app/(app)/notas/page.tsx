import { NotesView } from "@/components/Notes";
import { getNotes } from "@/lib/life-queries";

export default async function NotesPage() {
  return (
    <div className="space-y-4">
      <h1 className="page-title px-1">Notas</h1>
      <NotesView notes={await getNotes()} />
    </div>
  );
}
