import { serviceClient } from "@/lib/supabase";
async function main() {
  const db = serviceClient();
  const { data } = await db.from("profiles").select("email, created_at").order("created_at", { ascending: false });
  data?.forEach(r => console.log(r.created_at.slice(0, 10), r.email));
  console.log("\nTotal:", data?.length);
}
main().catch(console.error);
