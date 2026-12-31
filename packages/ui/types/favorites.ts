/** The bookmarked projects (keys) and solutions (ids). They live in the browser: the UI has no users. */
export interface Favorites {
  projects: string[];
  solutions: string[];
}
