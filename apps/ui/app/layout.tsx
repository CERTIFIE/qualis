import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { HeaderNav, HeaderSearch, SiteHeader } from "@/components/client";
import { DialogsProvider } from "@/components/dialogs";
import { LOCAL_PERMISSIONS, PermissionsProvider, type Permissions } from "@/components/permissions";
import { Logo } from "@/components/ui";
import { UserMenu } from "@/components/UserMenu";
import { getAccess } from "@/lib/auth/access";
import "./globals.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { default: "Qualis", template: "%s · Qualis" },
  description: "Code quality of your projects: quality gate, ratings, issues, coverage, duplications and complexity, read from the analyses of qualis analyze.",
  icons: { icon: "/logo.svg" },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Local mode: everything is allowed. Server mode: the signed-in person's permissions (none on the sign-in page).
  const access = await getAccess();
  const permissions: Permissions = access
    ? { mode: access.mode, admin: access.admin, localFolders: access.localFolders, upload: access.upload }
    : { ...LOCAL_PERMISSIONS, mode: "server", admin: false, localFolders: false, upload: false };
  return (
    <html lang="en">
      <body className="min-h-screen">
        <PermissionsProvider value={permissions}>
        <DialogsProvider>
          <SiteHeader>
            <div className="hdr-in">
              <Link href="/" className="brand" aria-label="Qualis home">
                <Logo />
                <b>Qualis</b>
              </Link>
              <Suspense>
                <HeaderNav />
              </Suspense>
              <div className="hdr-right">
                {(access || permissions.mode === "local") && (
                  <Suspense>
                    <HeaderSearch />
                  </Suspense>
                )}
                {access?.user && <UserMenu email={access.user.email} name={access.user.name} admin={access.admin} />}
              </div>
            </div>
          </SiteHeader>
          <main className="min-h-[calc(100vh-56px-100px)] pb-20">{children}</main>
          <footer className="ft-main">
            <div className="wrap">
              <span className="fbrand">
                <Logo />
                Qualis
              </span>
              <span>Open report format · any tool can read the same report.json</span>
            </div>
          </footer>
        </DialogsProvider>
        </PermissionsProvider>
      </body>
    </html>
  );
}
