/** Something the user must know about the manifests: one that cannot be read, versions that cannot be determined. */
export interface ManifestNote {
  level: "warning" | "info";
  message: string;
  path?: string;
}
