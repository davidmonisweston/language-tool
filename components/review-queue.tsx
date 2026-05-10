"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";

interface ReviewEntry {
  id: string;
  itemId: string;
  status: string;
  dueAt: string;
  item?: {
    text: string;
    translation: string;
  };
}

export function ReviewQueue({ items }: { items: ReviewEntry[] }) {
  const router = useRouter();
  const [messages, setMessages] = useState<Record<string, string>>({});

  async function handleSubmit(event: FormEvent<HTMLFormElement>, itemId: string) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const response = await fetch(`/api/reviews/${itemId}/attempt`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ inputText: String(form.get("inputText") ?? "") })
    });
    const data = await response.json();
    setMessages((current) => ({ ...current, [itemId]: data.hint }));
    router.refresh();
  }

  return (
    <ul className="list">
      {items.map((entry) => (
        <li key={entry.id} className="list-item">
          <div className="stack">
            <div className="row wrap">
              <div>
                <strong>{entry.item?.text}</strong>
                <p className="small muted">{entry.item?.translation}</p>
              </div>
              <div className="row wrap">
                <span className="pill">{entry.status}</span>
                <span className="small muted">Due {new Date(entry.dueAt).toLocaleDateString("en-GB")}</span>
                <Link href={`/items/${entry.itemId}`} className="button secondary">Item detail</Link>
              </div>
            </div>
            <form className="row wrap" onSubmit={(event) => handleSubmit(event, entry.itemId)}>
              <input name="inputText" placeholder="Type the Dutch item or a sentence using it" style={{ flex: 1, minWidth: 220, padding: "12px 14px", borderRadius: 14, border: "1px solid var(--border)" }} />
              <button className="button secondary" type="submit">Submit review</button>
            </form>
            {messages[entry.itemId] ? <p className="small muted">{messages[entry.itemId]}</p> : null}
          </div>
        </li>
      ))}
    </ul>
  );
}
