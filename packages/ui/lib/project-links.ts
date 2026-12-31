/** The addresses of the pages of projects and solutions. */
export class ProjectLinks {
  /** URL of a project page; `a` (the analysis) is kept when it is not the latest. */
  static to(slug: string, page = "", params: Record<string, string | number | null | undefined> = {}): string {
    const query = new URLSearchParams();

    for (const [name, value] of Object.entries(params)) {
      if (value !== null && value !== undefined && value !== "") {
        query.set(name, String(value));
      }
    }

    const path = ["/p", encodeURIComponent(slug), page].filter(Boolean).join("/");
    const text = query.toString();

    return text ? `${path}?${text}` : path;
  }

  /** URL of the dashboard of a solution. */
  static toSolution(id: string): string {
    return `/s/${encodeURIComponent(id)}`;
  }
}
