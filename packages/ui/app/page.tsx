import { Layouts } from "@/lib/layouts/layouts";
import { Workspace } from "@/lib/workspace";

export default async function HomePage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = "" } = await searchParams;
  const { Home } = await Layouts.current();

  return <Home snapshot={await Workspace.store().scan()} query={q} />;
}
