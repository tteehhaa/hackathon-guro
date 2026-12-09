import { Suspense } from "react";
import { connection } from "next/server";
import { revalidatePath } from "next/cache";
import { getPrisma, isDbConfigured } from "@/lib/prisma";

async function createUser(formData: FormData) {
  "use server";
  const email = String(formData.get("email") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim() || null;
  if (!email || !isDbConfigured()) return;
  await getPrisma().user.upsert({ where: { email }, update: { name }, create: { email, name } });
  revalidatePath("/");
}

async function UserList() {
  await connection(); // read fresh on every request
  if (!isDbConfigured()) {
    return (
      <p className="rounded-md border border-dashed border-zinc-300 p-4 text-sm text-zinc-500 dark:border-zinc-700">
        Database not connected. Set <code>DATABASE_URL</code> to enable this demo.
      </p>
    );
  }
  const users = await getPrisma().user.findMany({
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { posts: true } } },
  });

  if (users.length === 0) {
    return <p className="text-sm text-zinc-500">No users yet. Add one above.</p>;
  }

  return (
    <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
      {users.map((u) => (
        <li key={u.id} className="flex items-center justify-between py-3">
          <div>
            <p className="font-medium">{u.name ?? "(no name)"}</p>
            <p className="text-sm text-zinc-500">{u.email}</p>
          </div>
          <span className="text-xs text-zinc-500">{u._count.posts} posts</span>
        </li>
      ))}
    </ul>
  );
}

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-xl flex-1 px-6 py-16">
      <h1 className="text-3xl font-bold tracking-tight">Hackathon Starter</h1>
      <p className="mt-2 text-zinc-500">Next.js · TypeScript · Tailwind CSS · Prisma (SQLite)</p>

      <form action={createUser} className="mt-10 flex gap-2">
        <input
          name="email"
          type="email"
          required
          placeholder="email"
          className="flex-1 rounded-md border border-zinc-300 bg-transparent px-3 py-2 text-sm dark:border-zinc-700"
        />
        <input
          name="name"
          placeholder="name"
          className="w-32 rounded-md border border-zinc-300 bg-transparent px-3 py-2 text-sm dark:border-zinc-700"
        />
        <button className="rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background hover:opacity-90">
          Add
        </button>
      </form>

      <section className="mt-8">
        <Suspense fallback={<p className="text-sm text-zinc-500">Loading…</p>}>
          <UserList />
        </Suspense>
      </section>
    </main>
  );
}
