import { createClient } from "@/lib/supabase/server";
import { requireStaff } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { AssistantClient } from "./assistant-client";

export default async function AssistantPage() {
  const me = await requireStaff();
  const supabase = await createClient();
  const { data } = await supabase
    .from("ai_conversations")
    .select("id, title, messages")
    .eq("user_id", me.id)
    .order("updated_at", { ascending: false })
    .limit(15);

  const hasKey = Boolean(process.env.GEMINI_API_KEY);

  return (
    <>
      <PageHeader
        title="Gemini AI Assistant"
        subtitle="Controlled CRM & operations assistant with approval-gated actions."
      />
      {!hasKey && (
        <div className="mb-4 rounded-md border border-gold bg-gold/15 p-3 text-sm text-plum">
          <b>GEMINI_API_KEY</b> is not set in <code>.env.local</code> yet. Add your Google Gemini API key and restart the server to chat with live data.
        </div>
      )}
      <AssistantClient
        initialConversations={(data ?? []).map((c) => ({
          id: c.id,
          title: c.title,
          messages: Array.isArray(c.messages) ? (c.messages as { role: "user" | "assistant"; text: string }[]) : [],
        }))}
      />
    </>
  );
}
