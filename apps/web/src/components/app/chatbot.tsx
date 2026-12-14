"use client";

import { useState, useRef, useEffect } from "react";
import { usePathname } from "next/navigation";
import { MessageCircle, X, Send, Bot, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface Message {
  role: "user" | "assistant";
  content: string;
}

export function Chatbot({
  user,
}: {
  user: { name?: string | null; email?: string | null; image?: string | null };
}) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    {
      role: "assistant",
      content: `Hi ${user.name || "there"}! I'm your GrowthOS assistant. How can I help you today?`,
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  // The brand in view, if any. The server checks it against the user's memberships.
  const brandId = usePathname()?.match(/^\/app\/b\/([^/?]+)/)?.[1];

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  async function handleSend() {
    if (!input.trim() || loading) return;

    const userMessage = input.trim();
    setInput("");
    setMessages((prev) => [...prev, { role: "user", content: userMessage }]);
    setLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: userMessage, brandId }),
      });

      if (!res.ok) throw new Error("Failed to fetch response");

      const data = (await res.json()) as { ok: boolean; data?: { message: string } };
      if (!data.ok || !data.data) throw new Error("Unexpected response");
      const reply = data.data.message;
      setMessages((prev) => [...prev, { role: "assistant", content: reply }]);
    } catch (_err) {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: "Sorry, I encountered an error answering your question." },
      ]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed bottom-6 right-6 z-50">
      {open ? (
        <Card className="flex h-[500px] w-80 flex-col border-purple-200 shadow-2xl sm:w-96">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 rounded-t-lg bg-gradient-to-r from-purple-600 to-pink-500 p-4 text-white">
            <div className="flex items-center gap-2">
              <Bot className="size-5" />
              <CardTitle className="text-lg">GrowthOS Assistant</CardTitle>
            </div>
            <Button
              variant="ghost"
              size="icon-sm"
              className="text-white hover:bg-transparent hover:text-white/80"
              onClick={() => setOpen(false)}
            >
              <X className="size-5" />
            </Button>
          </CardHeader>
          <CardContent className="flex-1 space-y-4 overflow-y-auto p-4" ref={scrollRef}>
            {messages.map((m, i) => (
              <div
                key={i}
                className={cn(
                  "flex items-start gap-2",
                  m.role === "user" ? "flex-row-reverse" : "flex-row",
                )}
              >
                <div
                  className={cn(
                    "flex size-8 shrink-0 items-center justify-center rounded-full",
                    m.role === "user"
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground",
                  )}
                >
                  {m.role === "user" ? <User className="size-4" /> : <Bot className="size-4" />}
                </div>
                <div
                  className={cn(
                    "max-w-[80%] rounded-lg px-3 py-2 text-sm",
                    m.role === "user" ? "bg-primary text-primary-foreground" : "bg-muted",
                  )}
                >
                  {m.content}
                </div>
              </div>
            ))}
            {loading && (
              <div className="flex items-start gap-2">
                <div className="bg-muted text-muted-foreground flex size-8 shrink-0 items-center justify-center rounded-full">
                  <Bot className="size-4" />
                </div>
                <div className="bg-muted animate-pulse rounded-lg px-3 py-2 text-sm">
                  Thinking...
                </div>
              </div>
            )}
          </CardContent>
          <CardFooter className="border-t p-3">
            <form
              className="flex w-full gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                handleSend();
              }}
            >
              <input
                type="text"
                placeholder="Ask me anything..."
                className="border-input placeholder:text-muted-foreground focus-visible:ring-ring flex-1 rounded-md border bg-transparent px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                disabled={loading}
              />
              <Button
                type="submit"
                size="icon"
                disabled={!input.trim() || loading}
                className="border-0 bg-gradient-to-r from-purple-600 to-pink-500 text-white hover:opacity-90"
              >
                <Send className="size-4" />
              </Button>
            </form>
          </CardFooter>
        </Card>
      ) : (
        <Button
          size="icon"
          onClick={() => setOpen(true)}
          className="size-14 rounded-full border-0 bg-gradient-to-r from-purple-600 to-pink-600 text-white shadow-xl transition-transform hover:scale-105 hover:opacity-90"
        >
          <MessageCircle className="size-6" />
        </Button>
      )}
    </div>
  );
}
