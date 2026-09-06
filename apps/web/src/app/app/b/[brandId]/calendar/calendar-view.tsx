"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { TZDate } from "@date-fns/tz";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { StatusBadge } from "@/components/app/status-badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/fetcher";
import { labelize, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

interface Item {
  id: string;
  title: string;
  status: string;
  format: string;
  language: string;
  scheduledAt: string | null;
  createdAt: string;
  publishedAt: string | null;
  platforms: string[];
}

const DOT: Record<string, string> = {
  DRAFT: "bg-muted-foreground",
  NEEDS_APPROVAL: "bg-amber-500",
  APPROVED: "bg-emerald-500",
  SCHEDULED: "bg-sky-500",
  PUBLISHING: "bg-indigo-500",
  PUBLISHED: "bg-violet-600",
  FAILED: "bg-red-500",
};

export function CalendarView({
  brandId,
  timezone,
  month,
  view,
  items,
}: {
  brandId: string;
  timezone: string;
  month?: string;
  view: "month" | "list";
  items: Item[];
}) {
  const router = useRouter();
  const base = month
    ? new TZDate(`${month}-01T00:00:00`, timezone)
    : new TZDate(new Date(), timezone);
  const start = startOfWeek(startOfMonth(base), { weekStartsOn: 1 });
  const end = endOfWeek(endOfMonth(base), { weekStartsOn: 1 });
  const days = eachDayOfInterval({ start, end });
  const dateOf = (i: Item) =>
    new TZDate(new Date(i.publishedAt ?? i.scheduledAt ?? i.createdAt), timezone);
  const [resched, setResched] = useState<Item | null>(null);
  const [when, setWhen] = useState("");
  const byDay = useMemo(() => {
    const m = new Map<string, Item[]>();
    for (const i of items) {
      const k = format(dateOf(i), "yyyy-MM-dd");
      m.set(k, [...(m.get(k) ?? []), i]);
    }
    return m;
  }, [items]); // eslint-disable-line react-hooks/exhaustive-deps
  const nav = (delta: number) =>
    router.push(
      `/app/b/${brandId}/calendar?month=${format(addMonths(base, delta), "yyyy-MM")}&view=${view}`,
    );

  async function doReschedule() {
    if (!resched) return;
    try {
      await api(`/api/brands/${brandId}/content/${resched.id}/reschedule`, {
        method: "POST",
        json: { scheduledAt: new Date(when).toISOString(), timezone },
      });
      toast.success("Rescheduled");
      setResched(null);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    }
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <Button variant="outline" size="icon-sm" onClick={() => nav(-1)}>
            <ChevronLeft />
          </Button>
          <div className="w-36 text-center font-semibold">{format(base, "MMMM yyyy")}</div>
          <Button variant="outline" size="icon-sm" onClick={() => nav(1)}>
            <ChevronRight />
          </Button>
        </div>
        <Tabs
          value={view}
          onValueChange={(v) =>
            router.push(`/app/b/${brandId}/calendar?month=${format(base, "yyyy-MM")}&view=${v}`)
          }
        >
          <TabsList>
            <TabsTrigger value="month">Month</TabsTrigger>
            <TabsTrigger value="list">List</TabsTrigger>
          </TabsList>
        </Tabs>
        <div className="text-muted-foreground flex flex-wrap gap-3 text-xs">
          {Object.entries(DOT).map(([k, c]) => (
            <span key={k} className="flex items-center gap-1">
              <span className={cn("h-2 w-2 rounded-full", c)} />
              {labelize(k)}
            </span>
          ))}
        </div>
      </div>

      {view === "month" ? (
        <Card className="overflow-hidden">
          <div className="bg-muted/50 text-muted-foreground grid grid-cols-7 border-b text-center text-xs font-semibold uppercase">
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
              <div key={d} className="py-2">
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {days.map((d) => {
              const key = format(d, "yyyy-MM-dd");
              const list = byDay.get(key) ?? [];
              const today = isSameDay(d, new TZDate(new Date(), timezone));
              return (
                <div
                  key={key}
                  className={cn(
                    "min-h-[96px] border-b border-r p-1.5 text-xs",
                    !isSameMonth(d, base) && "bg-muted/30 text-muted-foreground",
                  )}
                >
                  <div
                    className={cn(
                      "mb-1 inline-flex h-5 w-5 items-center justify-center rounded-full",
                      today && "bg-primary text-primary-foreground",
                    )}
                  >
                    {format(d, "d")}
                  </div>
                  <div className="space-y-1">
                    {list.slice(0, 3).map((i) => (
                      <Link
                        key={i.id}
                        href={`/app/b/${brandId}/studio/${i.id}`}
                        className="bg-card hover:bg-accent flex items-center gap-1 truncate rounded px-1 py-0.5"
                        title={i.title}
                      >
                        <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", DOT[i.status])} />
                        <span className="truncate">{i.title}</span>
                      </Link>
                    ))}
                    {list.length > 3 ? (
                      <div className="text-muted-foreground">+{list.length - 3} more</div>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      ) : (
        <Card className="divide-y">
          {items.length === 0 ? (
            <p className="text-muted-foreground p-6 text-sm">No content yet.</p>
          ) : (
            [...items]
              .sort((a, b) => dateOf(a).getTime() - dateOf(b).getTime())
              .map((i) => (
                <div key={i.id} className="flex flex-wrap items-center gap-3 p-3 text-sm">
                  <span className={cn("h-2 w-2 rounded-full", DOT[i.status])} />
                  <div className="text-muted-foreground w-40 text-xs">
                    {formatDateTime(dateOf(i), timezone)}
                  </div>
                  <Link
                    href={`/app/b/${brandId}/studio/${i.id}`}
                    className="min-w-0 flex-1 truncate font-medium hover:underline"
                  >
                    {i.title}
                  </Link>
                  <StatusBadge status={i.status} />
                  <span className="text-muted-foreground text-xs">
                    {labelize(i.format)} · {labelize(i.language)}
                    {i.platforms.length ? ` · ${i.platforms.join(", ")}` : ""}
                  </span>
                  {i.status === "SCHEDULED" ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setResched(i);
                        setWhen(format(dateOf(i), "yyyy-MM-dd'T'HH:mm"));
                      }}
                    >
                      Reschedule
                    </Button>
                  ) : null}
                </div>
              ))
          )}
        </Card>
      )}

      <Dialog open={Boolean(resched)} onOpenChange={(o) => !o && setResched(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reschedule</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>New time ({timezone})</Label>
              <Input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
            </div>
            <Button className="w-full" onClick={doReschedule}>
              Save
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
