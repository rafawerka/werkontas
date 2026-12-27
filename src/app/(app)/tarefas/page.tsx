import { NewTask, TaskList } from "@/components/Tasks";
import { todayISO } from "@/lib/dates";
import { getDoneTasks, getOpenTasks } from "@/lib/life-queries";

export default async function TasksPage() {
  const today = todayISO();
  const [open, done] = await Promise.all([getOpenTasks(), getDoneTasks()]);
  const groups = [
    { title: "Atrasadas", tasks: open.filter((t) => t.dueDate && t.dueDate < today) },
    { title: "Hoje", tasks: open.filter((t) => t.dueDate === today) },
    { title: "Próximas", tasks: open.filter((t) => t.dueDate && t.dueDate > today) },
    { title: "Sem data", tasks: open.filter((t) => !t.dueDate) },
  ].filter((g) => g.tasks.length > 0);

  return (
    <div className="space-y-5">
      <h1 className="page-title px-1">Tarefas</h1>
      <NewTask today={today} />
      {groups.length === 0 && (
        <p className="px-1 py-8 text-center text-sm text-muted">
          {done.length ? "Tudo feito por aqui." : "Nenhuma tarefa ainda. Escreva a primeira no campo acima."}
        </p>
      )}
      {groups.map((g) => (
        <section key={g.title} className="space-y-2">
          <h2 className="section-title">{g.title}</h2>
          <TaskList tasks={g.tasks} today={today} />
        </section>
      ))}
      {done.length > 0 && (
        <details>
          <summary className="cursor-pointer px-1 py-2 text-sm font-medium text-muted">Concluídas ({done.length})</summary>
          <div className="mt-2">
            <TaskList tasks={done} today={today} />
          </div>
        </details>
      )}
    </div>
  );
}
