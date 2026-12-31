import { Ajv2020, type ErrorObject, type ValidateFunction } from "ajv/dist/2020.js";
import addFormatsModule, { type FormatsPlugin } from "ajv-formats";
import { loadSchema, SCHEMA_IDS, SCHEMA_NAMES, type SchemaName } from "@qualis/schema";
import type { ValidationResult } from "./validation-result.js";

/** A published schema, or a `$defs` entry of one (`schema#/$defs/Name`). */
export type SchemaRef = SchemaName | `${SchemaName}#/$defs/${string}`;

/** Validates data against the published schemas, compiled once per process. */
export class SchemaValidator {
  private static ajv: Ajv2020 | undefined;
  private static readonly validators = new Map<string, ValidateFunction>();

  static validate(schema: SchemaRef, data: unknown): ValidationResult {
    const [name, fragment] = schema.split("#") as [SchemaName, string | undefined];
    const ref = fragment ? `${SCHEMA_IDS[name]}#${fragment}` : SCHEMA_IDS[name];
    const fn = SchemaValidator.validator(ref);
    const valid = fn(data);

    return { valid, errors: valid ? [] : SchemaValidator.formatErrors(fn.errors) };
  }

  private static instance(): Ajv2020 {
    if (!SchemaValidator.ajv) {
      // ajv-formats is CommonJS; its default export shape differs between loaders.
      const formats = addFormatsModule as FormatsPlugin & { default?: FormatsPlugin };
      const ajv = new Ajv2020({ allErrors: true, strict: false });

      (formats.default ?? formats)(ajv);

      for (const name of SCHEMA_NAMES) {
        ajv.addSchema(loadSchema(name));
      }

      SchemaValidator.ajv = ajv;
    }

    return SchemaValidator.ajv;
  }

  private static validator(ref: string): ValidateFunction {
    const known = SchemaValidator.validators.get(ref);

    if (known) {
      return known;
    }

    const fn = SchemaValidator.instance().getSchema(ref);

    if (!fn) {
      throw new Error(`Unknown schema ${ref}`);
    }

    SchemaValidator.validators.set(ref, fn);

    return fn;
  }

  private static formatErrors(errors: ErrorObject[] | null | undefined): string[] {
    return (errors ?? []).slice(0, 20).map((e) => `${e.instancePath || "/"} ${e.message ?? "is invalid"}`);
  }
}
