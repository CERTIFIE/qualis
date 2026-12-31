/** The names of what is released for the repository `owner/name`: packages, pages, image. */
export class Publisher {
  /** @param {string} repository */
  constructor(repository) {
    const [owner = "", name] = repository.split("/");

    if (name === undefined) {
      throw new Error(`Repository "${repository}" is not <owner>/<name>.`);
    }

    this.scope = `@${owner.toLowerCase()}`;
    this.repoUrl = `https://github.com/${owner}/${name}`;
    this.site = `https://${owner.toLowerCase()}.github.io/${name}/`;
    this.uiImage = `ghcr.io/${owner.toLowerCase()}/${name.toLowerCase()}-ui`;
  }

  /**
   * The published name of a package: qualis -> @certifie/qualis, @qualis/core -> @certifie/qualis-core.
   *
   * @param {string} name
   */
  scopedName(name) {
    return name.startsWith("@qualis/")
      ? `${this.scope}/qualis-${name.slice("@qualis/".length)}`
      : `${this.scope}/${name}`;
  }

  /**
   * The fields of a package.json that say where the package comes from.
   *
   * @param {string} directory
   */
  manifestFields(directory) {
    return {
      repository: { type: "git", url: `git+${this.repoUrl}.git`, directory },
      homepage: this.site,
      bugs: { url: `${this.repoUrl}/issues` },
      // Scoped packages are private by default on npmjs: these are public (GitHub Packages ignores the field).
      publishConfig: { access: "public" },
    };
  }
}
