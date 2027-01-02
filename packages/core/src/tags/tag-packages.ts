import path from "node:path";

/** What a package says about the project that uses it. */
type PackageUse = "frontend" | "backend" | "database" | "open-api" | "api-description";

/** The patterns of the names of the packages of an ecosystem. */
type PackageNames = Readonly<Record<PackageUse, RegExp>>;

/** What the packages of a manifest say about a project: `package.json`, `*.csproj`, `Gemfile`. */
export class TagPackages {
  static readonly PATTERNS: readonly string[] = ["**/package.json", "**/*.csproj", "**/packages.config", "**/Gemfile"];

  private static readonly NPM: PackageNames = {
    frontend:
      /^(?:react-dom|react-native|preact|vue|svelte|solid-js|lit|@angular\/core|next|nuxt|electron|gatsby|astro|jquery|bootstrap|@remix-run\/react)$/,
    backend:
      /^(?:express|fastify|koa|hono|restify|polka|h3|elysia|@hapi\/hapi|@nestjs\/core|@adonisjs\/core|@feathersjs\/feathers|@apollo\/server|apollo-server(?:-\w+)?|graphql-yoga|@trpc\/server|firebase-functions|@azure\/functions|@google-cloud\/functions-framework)$/,
    database:
      /^(?:pg|postgres|mysql2?|mariadb|mongodb|mongoose|mssql|tedious|oracledb|sqlite3?|better-sqlite3|knex|sequelize|typeorm|drizzle-orm|kysely|objection|@prisma\/client|@mikro-orm\/core|@neondatabase\/serverless|@aws-sdk\/client-dynamodb)$/,
    "open-api": /^(?:oidc-provider|(?:@node-oauth\/)?oauth2-server|oauth2orize|passport-headerapikey)$/,
    "api-description":
      /^(?:swagger-(?:ui-express|jsdoc)|@fastify\/swagger|@nestjs\/swagger|koa2?-swagger\S*|tsoa|@hono\/zod-openapi)$/,
  };

  private static readonly NUGET: PackageNames = {
    frontend: /^Microsoft\.AspNetCore\.Components\.WebAssembly$/i,
    backend:
      /^(?:Microsoft\.Azure\.Functions\.Worker|Microsoft\.NET\.Sdk\.Functions|Microsoft\.AspNet\.(?:Mvc|WebApi)|Grpc\.AspNetCore|Amazon\.Lambda\.Core|FastEndpoints)$/i,
    database:
      /^(?:Microsoft\.EntityFrameworkCore(?:\..+)?|EntityFramework|Dapper|Npgsql(?:\..+)?|(?:Microsoft|System)\.Data\.SqlClient|Microsoft\.Data\.Sqlite|MySql\.Data|MySqlConnector|MongoDB\.Driver|NHibernate|Oracle\.ManagedDataAccess(?:\.Core)?|Marten|LiteDB)$/i,
    "open-api":
      /^(?:OpenIddict(?:\.(?:AspNetCore|Server.*))?|Duende\.IdentityServer(?:\..+)?|IdentityServer4|AspNetCore\.Authentication\.ApiKey)$/i,
    "api-description":
      /^(?:Swashbuckle\.AspNetCore|NSwag\.AspNetCore|Microsoft\.AspNetCore\.OpenApi|Scalar\.AspNetCore)$/i,
  };

  private static readonly GEMS: PackageNames = {
    frontend:
      /^(?:importmap-rails|turbo-rails|stimulus-rails|jsbundling-rails|cssbundling-rails|jquery-rails|webpacker|shakapacker|vite_rails)$/,
    backend: /^(?:rails|sinatra|hanami|roda|grape|padrino)$/,
    database: /^(?:pg|mysql2|trilogy|sqlite3|activerecord|sequel|mongoid|mongo|tiny_tds|ruby-oci8)$/,
    "open-api": /^(?:doorkeeper|rodauth-oauth)$/,
    "api-description": /^(?:rswag(?:-\w+)?|grape-swagger|apipie-rails)$/,
  };

  private static readonly NUGET_NAME = /<(?:PackageReference|package)\s[^<>]{0,200}?\b(?:Include|id)="([^"]+)"/gi;
  private static readonly GEM_NAME = /^[ \t]*gem[ (]{1,4}["']([\w-]+)["']/gm;
  private static readonly WEB_SDK = /<Project\s[^>]{0,200}\bSdk="Microsoft\.NET\.Sdk\.Web"/i;
  private static readonly BLAZOR_SDK = /<Project\s[^>]{0,200}\bSdk="Microsoft\.NET\.Sdk\.BlazorWebAssembly"/i;

  /** What the packages of a manifest say; nothing for a file that is not one. */
  static uses(file: string, content: string): PackageUse[] {
    switch (path.posix.basename(file)) {
      case "package.json":
        return TagPackages.ofNpm(content);
      case "Gemfile":
        return TagPackages.ofNames(TagPackages.GEMS, TagPackages.names(content, TagPackages.GEM_NAME));
      default:
        return /(?:\.csproj|^packages\.config)$/i.test(path.posix.basename(file)) ? TagPackages.ofNuget(content) : [];
    }
  }

  private static ofNuget(content: string): PackageUse[] {
    return [
      ...(TagPackages.WEB_SDK.test(content) ? (["backend"] as const) : []),
      ...(TagPackages.BLAZOR_SDK.test(content) ? (["frontend"] as const) : []),
      ...TagPackages.ofNames(TagPackages.NUGET, TagPackages.names(content, TagPackages.NUGET_NAME)),
    ];
  }

  /** A page often has its libraries among the development ones, because a tool puts them in the bundle. */
  private static ofNpm(content: string): PackageUse[] {
    const used = TagPackages.ofNames(TagPackages.NPM, TagPackages.keys(content, "dependencies"));
    const bundled = TagPackages.ofNames(TagPackages.NPM, TagPackages.keys(content, "devDependencies"));

    return [...used, ...bundled.filter((use) => use === "frontend")];
  }

  private static keys(content: string, section: string): string[] {
    try {
      const manifest = JSON.parse(content) as Record<string, unknown> | null;
      const packages = manifest?.[section];

      return packages && typeof packages === "object" ? Object.keys(packages) : [];
    } catch {
      return [];
    }
  }

  private static names(content: string, pattern: RegExp): string[] {
    return [...content.matchAll(pattern)].map(([, name = ""]) => name);
  }

  private static ofNames(patterns: PackageNames, names: readonly string[]): PackageUse[] {
    const uses = Object.keys(patterns) as PackageUse[];

    return uses.filter((use) => names.some((name) => patterns[use].test(name)));
  }
}
