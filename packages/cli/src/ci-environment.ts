/** Whether qualis runs in a CI pipeline. */
export class CiEnvironment {
  /** CI set to anything but false/0 (GitHub Actions, GitLab…), or the variable of Azure, Jenkins, Buildkite, TeamCity. */
  static detected(env: NodeJS.ProcessEnv = process.env): boolean {
    const ci = env["CI"]?.trim().toLowerCase();

    if (ci !== undefined && ci !== "" && ci !== "false" && ci !== "0") {
      return true;
    }

    return Boolean(env["TF_BUILD"] || env["JENKINS_URL"] || env["BUILDKITE"] || env["TEAMCITY_VERSION"]);
  }
}
