import Link from "next/link";
import Image from "next/image";
import { createClient as createPublicClient } from "@supabase/supabase-js";
import { MapPin, MessageCircle, Phone } from "lucide-react";
import { supabaseConfigured } from "@/lib/supabase/server";
import { PublicEnquiryForm } from "@/components/public-enquiry-form";
import { btn } from "@/components/ui";

export const revalidate = 60;

const PHONE = process.env.NEXT_PUBLIC_HALL_PHONE;
const WHATSAPP = process.env.NEXT_PUBLIC_HALL_WHATSAPP;
const ADDRESS = process.env.NEXT_PUBLIC_HALL_ADDRESS;
const MAP = process.env.NEXT_PUBLIC_HALL_MAP_EMBED_URL;

export default async function Home() {
  let halls: { id: string; name: string; capacity: number | null; description: string | null }[] = [];
  let packages: { id: string; name: string; description: string | null; base_price: number | null }[] = [];
  if (supabaseConfigured()) {
    try {
      // Anonymous visitors can read only published halls/packages (see public_read policies).
      const db = createPublicClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      );
      halls = (await db.from("halls").select("id, name, capacity, description").eq("is_active", true).is("deleted_at", null)).data ?? [];
      packages = (await db.from("packages").select("id, name, description, base_price").eq("is_active", true).is("deleted_at", null)).data ?? [];
    } catch { /* render without dynamic content */ }
  }

  const nav = [["About", "#about"], ["Hall", "#hall"], ["Packages", "#packages"], ["Gallery", "#gallery"], ["Contact", "#enquire"]];
  const eventCats = ["Weddings", "Receptions", "Engagements", "Birthdays", "Anniversaries", "Corporate events"];

  return (
    <>
      <header className="sticky top-0 z-30 bg-royal text-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
          <Link href="/" className="flex items-center gap-3">
            <Image src="/logo.jpg" alt="SMS Party Hall" width={40} height={40} className="h-10 w-10 rounded-md border border-champagne/40 object-cover" />
            <span className="font-heading text-xl text-champagne">SMS Party Hall</span>
          </Link>
          <nav className="hidden gap-6 text-sm font-medium md:flex">
            {nav.map(([l, h]) => <a key={h} href={h} className="text-white/85 hover:text-gold">{l}</a>)}
          </nav>
          <Link href="/login" className="text-sm text-white/70 hover:text-white">Staff login</Link>
        </div>
      </header>

      <section className="bg-royal text-white">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-20 md:grid-cols-5 md:py-28">
          <div className="md:col-span-3">
            <div className="mb-6 h-px w-20 bg-champagne" />
            <h1 className="max-w-2xl font-heading text-4xl font-semibold !text-white md:text-6xl">
              Celebrate life&rsquo;s finest moments with us
            </h1>
            <p className="mt-5 max-w-xl text-lg text-white/80">
              An elegant venue for weddings, receptions and celebrations, with attentive hospitality from first enquiry to final farewell.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a href="#enquire" className={btn.primary}>Book an Event</a>
              <a href="#hall" className="inline-flex items-center rounded-md border border-champagne/70 px-4 py-2 text-sm font-medium text-champagne hover:bg-white/10">Explore Our Hall</a>
            </div>
          </div>
          <div className="flex justify-center md:col-span-2">
            <Image
              src="/logo.jpg"
              alt="SMS Party Hall Crest"
              width={288}
              height={288}
              className="w-60 rounded-xl border border-champagne/50 object-cover md:w-72"
            />
          </div>
        </div>
      </section>

      <section id="about" className="mx-auto max-w-6xl px-4 py-16">
        <h2 className="text-3xl font-semibold">About SMS Party Hall</h2>
        <div className="my-4 h-px w-16 bg-champagne" />
        <p className="max-w-2xl text-muted">
          SMS Party Hall is a venue for families and organisations to host memorable events. Contact our team to discuss your date, guest count and requirements.
        </p>
      </section>

      <section id="hall" className="bg-white py-16">
        <div className="mx-auto max-w-6xl px-4">
          <h2 className="text-3xl font-semibold">Our Hall</h2>
          <div className="my-4 h-px w-16 bg-champagne" />
          {halls.length ? (
            <div className="grid gap-4 md:grid-cols-2">
              {halls.map((h) => (
                <article key={h.id} className="rounded-lg border border-champagne/60 bg-ivory p-6">
                  <h3 className="text-xl font-semibold">{h.name}</h3>
                  {h.capacity && <p className="mt-1 text-sm text-muted">Capacity: {h.capacity} guests</p>}
                  {h.description && <p className="mt-3 text-sm">{h.description}</p>}
                </article>
              ))}
            </div>
          ) : <p className="text-muted">Hall details will be published here shortly. Please contact us for a visit.</p>}
        </div>
      </section>

      <section id="packages" className="mx-auto max-w-6xl px-4 py-16">
        <h2 className="text-3xl font-semibold">Event Packages</h2>
        <div className="my-4 h-px w-16 bg-champagne" />
        {packages.length ? (
          <div className="grid gap-4 md:grid-cols-3">
            {packages.map((p) => (
              <article key={p.id} className="rounded-lg border border-champagne/60 bg-white p-6">
                <h3 className="text-lg font-semibold">{p.name}</h3>
                {p.description && <p className="mt-2 text-sm text-muted">{p.description}</p>}
                {p.base_price != null && <p className="money mt-3">From ₹{Number(p.base_price).toLocaleString("en-IN")}</p>}
              </article>
            ))}
          </div>
        ) : <p className="text-muted">Package details are available on request. Send us an enquiry for a tailored quote.</p>}
      </section>

      <section className="bg-white py-16">
        <div className="mx-auto max-w-6xl px-4">
          <h2 className="text-3xl font-semibold">Events we host</h2>
          <div className="my-4 h-px w-16 bg-champagne" />
          <ul className="flex flex-wrap gap-3">
            {eventCats.map((c) => <li key={c} className="rounded-full border border-champagne bg-ivory px-4 py-2 text-sm">{c}</li>)}
          </ul>
        </div>
      </section>

      <section id="gallery" className="mx-auto max-w-6xl px-4 py-16">
        <h2 className="text-3xl font-semibold">Gallery</h2>
        <div className="my-4 h-px w-16 bg-champagne" />
        <p className="text-muted">Venue photographs will be displayed here once uploaded. Visit us to see the hall in person.</p>
      </section>

      <section id="enquire" className="bg-royal py-16">
        <div className="mx-auto max-w-3xl px-4">
          <h2 className="text-3xl font-semibold !text-white">Plan your event</h2>
          <p className="mb-6 mt-2 text-white/75">Share a few details and we will get back to you.</p>
          <PublicEnquiryForm />
        </div>
      </section>

      <footer className="bg-royal-900 text-white/80">
        <div className="mx-auto grid max-w-6xl gap-6 px-4 py-10 md:grid-cols-3">
          <div>
            <p className="font-heading text-lg text-champagne">SMS Party Hall</p>
            {ADDRESS && <p className="mt-2 flex gap-2 text-sm"><MapPin className="h-4 w-4 shrink-0" />{ADDRESS}</p>}
          </div>
          <div className="space-y-2 text-sm">
            {PHONE && <a href={`tel:${PHONE}`} className="flex items-center gap-2 hover:text-gold"><Phone className="h-4 w-4" />{PHONE}</a>}
            {WHATSAPP && <a href={`https://wa.me/${WHATSAPP.replace(/\D/g, "")}`} className="flex items-center gap-2 hover:text-gold"><MessageCircle className="h-4 w-4" />WhatsApp us</a>}
            {!PHONE && !WHATSAPP && <p>Contact details will be added shortly.</p>}
          </div>
          {MAP && <iframe src={MAP} title="Map" loading="lazy" className="h-40 w-full rounded-md border-0" />}
        </div>
      </footer>
    </>
  );
}
