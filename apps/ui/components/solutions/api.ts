// Solutions: New solution, Add projects, Move to solution, Rename, Remove solution and the solution menu.
// A project belongs to at most one solution; picking one that is in another solution moves it. Nothing on disk changes.

export interface ProjectItem {
  key: string;
  name: string;
  solution: { id: string; name: string } | null;
}

export interface SolutionItem {
  id: string;
  name: string;
  folder: string | null;
  projects: string[];
}

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export async function json<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init ? { ...init, headers: { "Content-Type": "application/json" } } : undefined);

  return (await res.json()) as T;
}
