import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/LoginForm";
import { Logo } from "@/components/ui";
import { authConfig, getAccess } from "@/lib/auth/access";
import { safeNext } from "@/lib/auth/config";

export const metadata: Metadata = { title: "Sign in" };

type Props = { searchParams: Promise<{ next?: string; error?: string }> };

/** Server mode: the sign-in page. Local mode has no sign-in, so it goes to the projects. */
export default async function LoginPage({ searchParams }: Props) {
  const config = authConfig();
  const sp = await searchParams;
  const next = safeNext(sp.next);
  if (config.mode === "local") redirect("/");
  if (await getAccess()) redirect(next);
  return (
    <div className="wrap">
      <div className="card mx-auto mt-16 max-w-[400px] p-7">
        <div className="mb-5 grid justify-items-center gap-2 text-center">
          <Logo className="size-9" />
          <h1 className="title m-0 text-xl">Sign in to Qualis</h1>
          <div className="text-xs text-faint">{new URL(config.publicUrl).host}</div>
        </div>
        <LoginForm next={next} oidc={config.oidc?.name ?? null} github={Boolean(config.github)} password={config.methods.includes("password")} error={sp.error ?? null} />
      </div>
    </div>
  );
}
