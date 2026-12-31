// The README files written into the released packages.
/** @import { Publisher } from "./publisher.mjs" */

/**
 * How to install a package, by its name in this repository.
 *
 * @param {string} sourceName
 * @param {string} name
 * @param {string} scope
 */
function installation(sourceName, name, scope) {
  if (sourceName === "qualis") {
    return `\`\`\`bash
npm install --global ${scope}/qualis
qualis analyze
\`\`\`

Or as a development dependency of a project: \`npm install --save-dev ${scope}/qualis\`, then \`npx qualis analyze\`.`;
  }

  return `This package is installed with the \`qualis\` command line (\`npm install --global ${scope}/qualis\`). To use it on its own, install it under its source name, so that the imports work unchanged:

\`\`\`bash
npm install ${sourceName}@npm:${name}
\`\`\``;
}

/**
 * Short README of a package that has none: what it is and where the documentation is. The page of the package on npmjs
 * shows it.
 *
 * @param {{ sourceName: string, name: string, description: string | undefined, directory: string }} pkg
 * @param {Publisher} publisher
 */
export function packageReadme({ sourceName, name, description, directory }, publisher) {
  return `# ${name}

${description ?? "Part of Qualis, open static code analysis."}

${installation(sourceName, name, publisher.scope)}

- Documentation: ${publisher.site}
- Source code: ${publisher.repoUrl} (\`${directory}\`)
- License: Apache-2.0
`;
}

/**
 * @param {string} name
 * @param {string | undefined} description
 * @param {Publisher} publisher
 */
export function uiReadme(name, description, publisher) {
  return `# ${name}

${description}

\`\`\`bash
npm install --global ${name}
qualis-ui start
\`\`\`

\`qualis-ui start [dir...]\` serves the UI on http://127.0.0.1:3000 (or the next free port) on the projects of these folders,
by default the current one: the analyses written by \`qualis analyze\` in \`.qualis/\`. It writes nothing. Options: \`--port\`,
\`--host\`, \`--browse-root\`, \`--open\`; \`qualis-ui --help\` lists them.

Without installing it: \`npx ${name} start\`. The UI is also published as a Docker image:
\`${publisher.uiImage}\`.

- Documentation: ${publisher.site}
- Source code: ${publisher.repoUrl} (\`packages/ui\`)
- License: Apache-2.0
`;
}

/**
 * The README of the archive with the command and all its dependencies.
 *
 * @param {string} bundleName
 * @param {string} version
 * @param {Publisher} publisher
 */
export function bundleReadme(bundleName, version, publisher) {
  return `Qualis ${version}: the qualis command with all its dependencies.

Requirements: Node.js 20.19 or later. Optional: .NET SDK 10 for the Roslyn rule pack.

Run it in place:        node ${bundleName}/dist/bin.js analyze path/to/project
Or install it globally: npm install --global ./${bundleName}

Documentation: ${publisher.site}
Source code:   ${publisher.repoUrl}
`;
}
