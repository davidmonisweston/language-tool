import { languageItems } from "@/lib/data";

export function getConversationTargetPhrases(itemIds: string[]): string[] {
  const phrases = itemIds
    .map((id) => languageItems.find((item) => item.id === id)?.text ?? "")
    .map((text) => text.replace(/[.!?]+$/u, "").trim())
    .filter((text) => text.length > 0);

  return [...new Set(phrases)];
}
