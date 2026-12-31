/** Props of the pages of the documentation, as Next.js gives them. */
export interface DocsPageProps {
  params: Promise<{ slug?: string[] }>;
}
