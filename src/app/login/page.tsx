import Image from "next/image";
import { supabaseConfigured } from "@/lib/supabase/server";
import { getSessionProfile } from "@/lib/auth";
import { signOut } from "./actions";
import { LoginForm } from "./login-form";

export default async function LoginPage({ searchParams }: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const { next, error } = await searchParams;
  const configured = supabaseConfigured();
  const current = configured ? await getSessionProfile().catch(() => null) : null;

  return (
    <main className="grid min-h-screen place-items-center bg-royal px-4">
      <div className="w-full max-w-sm rounded-lg border border-champagne bg-white p-8">
        <div className="flex items-center gap-3">
          <Image src="/logo.jpg" alt="SMS Party Hall" width={48} height={48} className="h-12 w-12 rounded-md border border-champagne object-cover" />
          <div>
            <p className="font-heading text-xl text-royal">SMS Party Hall</p>
            <h1 className="text-lg font-semibold">Portal Sign In</h1>
          </div>
        </div>
        <div className="my-4 h-px bg-champagne" />
        {!configured ? (
          <p className="text-sm text-danger">
            Supabase is not configured. Copy <code>.env.example</code> to <code>.env.local</code> and add your project keys.
          </p>
        ) : (
          <>
            {current && (
              <div className="mb-4 flex items-center justify-between gap-2 rounded-md border border-champagne/60 bg-ivory px-3 py-2 text-xs">
                <span className="truncate text-muted">
                  Signed in as <b className="text-plum">{current.email}</b> ({current.role === "employee" ? "Staff" : current.role})
                </span>
                <form action={signOut}>
                  <button className="shrink-0 font-semibold text-royal underline">Sign out</button>
                </form>
              </div>
            )}
            {error === "inactive" && (
              <p className="mb-4 rounded-md bg-gold/25 p-3 text-sm">
                Your account is awaiting activation by an administrator.
              </p>
            )}
            {error === "admin_only" && (
              <p className="mb-4 rounded-md bg-amber-100 p-3 text-xs font-medium text-amber-900">
                Sign in with an Admin account to access the Admin Dashboard.
              </p>
            )}
            {error === "staff_only" && (
              <p className="mb-4 rounded-md bg-amber-100 p-3 text-xs font-medium text-amber-900">
                Sign in with a Staff account to access the Staff Portal.
              </p>
            )}
            <LoginForm next={next} />
          </>
        )}
      </div>
    </main>
  );
}
