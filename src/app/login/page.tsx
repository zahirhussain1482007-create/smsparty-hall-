import Image from "next/image";
import { supabaseConfigured } from "@/lib/supabase/server";
import { LoginForm } from "./login-form";

export default async function LoginPage({ searchParams }: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const { next, error } = await searchParams;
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
        {!supabaseConfigured() ? (
          <p className="text-sm text-danger">
            Supabase is not configured. Copy <code>.env.example</code> to <code>.env.local</code> and add your project keys.
          </p>
        ) : (
          <>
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
