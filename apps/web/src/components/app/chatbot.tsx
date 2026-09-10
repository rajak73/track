"use client";

import { useState, useRef, useEffect } from "react";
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
  orgs,
  brands,
}: {
  user: { name?: string | null; email?: string | null; image?: string | null };
  orgs: { id: string; name: string }[];
  brands: { id: string; name: string }[];
}) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    { role: "assistant", content: `Hi ${user.name || "there"}! I'm your GrowthOS assistant. How can I help you today?` }
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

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
        body: JSON.stringify({
          message: userMessage,
          context: { user, orgs, brands }
        }),
      });

      if (!res.ok) throw new Error("Failed to fetch response");

      const data = await res.json();
      setMessages((prev) => [...prev, { role: "assistant", content: data.message }]);
    } catch (_err) {
      setMessages((prev) => [...prev, { role: "assistant", content: "Sorry, I encountered an error answering your question." }]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed bottom-6 right-6 z-50">
      {open ? (
        <Card className="w-80 sm:w-96 h-[500px] flex flex-col shadow-2xl border-purple-200">
          <CardHeader className="bg-gradient-to-r from-purple-600 to-pink-500 text-white rounded-t-lg flex flex-row items-center justify-between p-4 space-y-0">
            <div className="flex items-center gap-2">
              <Bot className="size-5" />
              <CardTitle className="text-lg">GrowthOS Assistant</CardTitle>
            </div>
            <Button variant="ghost" size="icon-sm" className="text-white hover:text-white/80 hover:bg-transparent" onClick={() => setOpen(false)}>
              <X className="size-5" />
            </Button>
          </CardHeader>
          <CardContent className="flex-1 overflow-y-auto p-4 space-y-4" ref={scrollRef}>
            {messages.map((m, i) => (
              <div key={i} className={cn("flex items-start gap-2", m.role === "user" ? "flex-row-reverse" : "flex-row")}>
                <div className={cn("flex size-8 shrink-0 items-center justify-center rounded-full", m.role === "user" ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>
                  {m.role === "user" ? <User className="size-4" /> : <Bot className="size-4" />}
                </div>
                <div className={cn("rounded-lg px-3 py-2 text-sm max-w-[80%]", m.role === "user" ? "bg-primary text-primary-foreground" : "bg-muted")}>
                  {m.content}
                </div>
              </div>
            ))}
            {loading && (
              <div className="flex items-start gap-2">
                <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                  <Bot className="size-4" />
                </div>
                <div className="rounded-lg bg-muted px-3 py-2 text-sm animate-pulse">
                  Thinking...
                </div>
              </div>
            )}
          </CardContent>
          <CardFooter className="p-3 border-t">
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
                className="flex-1 rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                disabled={loading}
              />
              <Button type="submit" size="icon" disabled={!input.trim() || loading} className="bg-gradient-to-r from-purple-600 to-pink-500 text-white border-0 hover:opacity-90">
                <Send className="size-4" />
              </Button>
            </form>
          </CardFooter>
        </Card>
      ) : (
        <Button
          size="icon"
          onClick={() => setOpen(true)}
          className="size-14 rounded-full shadow-xl bg-gradient-to-r from-purple-600 to-pink-600 text-white border-0 hover:opacity-90 hover:scale-105 transition-transform"
        >
          <MessageCircle className="size-6" />
        </Button>
      )}
    </div>
  );
}
