import { cookies } from "next/headers";
import { Theme } from "./theme";

/** The theme of the request. It is in a cookie, so the first page already has it. */
export class CurrentTheme {
  static async read(): Promise<Theme> {
    return Theme.parse((await cookies()).get(Theme.COOKIE)?.value);
  }
}
