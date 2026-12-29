import { BrandLoader } from "@/components/brand-loader";

export default function RootLoading() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#302039] p-6">
      <div className="w-full max-w-md">
        <BrandLoader label="Preparing your S.M.S Party Hall workspace…" variant="plum" />
      </div>
    </div>
  );
}
