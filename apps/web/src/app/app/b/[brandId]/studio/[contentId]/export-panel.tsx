"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, Copy, Download, ExternalLink, Send, Share2, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { api } from "@/lib/fetcher";
import { cn } from "@/lib/utils";

interface ExportPackage {
  contentItemId: string;
  media: {
    assetId: string;
    url: string;
    kind: string;
    durationSec: number | null;
    label: string | null;
  }[];
  coverImageUrl: string | null;
  captionWithLink: string;
  trackingUrl: string;
  trackingCode: string;
  recommendedPostingTime: { label: string; basis: string } | null;
  instructions: string[];
  aiDisclosure: string | null;
}

/**
 * Export-first publishing (BRD §9). This is the primary pilot path while Meta App Review
 * is outstanding: download, copy the caption with its tracking link, post manually, confirm.
 */
export function ExportPanel({
  brandId,
  contentId,
  alreadyPublished,
}: {
  brandId: string;
  contentId: string;
  alreadyPublished: boolean;
}) {
  const router = useRouter();
  const [pkg, setPkg] = useState<ExportPackage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [markOpen, setMarkOpen] = useState(false);
  const [form, setForm] = useState({ platform: "INSTAGRAM", postUrl: "" });
  const [file, setFile] = useState<File | null>(null);

  useEffect(() => {
    let live = true;
    api<ExportPackage>(`/api/brands/${brandId}/content/${contentId}/export`)
      .then((p) => live && setPkg(p))
      .catch(
        (e) =>
          live && setError(e instanceof Error ? e.message : "Could not build the export package"),
      );
    return () => {
      live = false;
    };
  }, [brandId, contentId]);

  async function copy(text: string, key: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied(null), 2000);
      toast.success("Copied");
    } catch {
      toast.error("Could not copy — select the text manually");
    }
  }

  /** One tap from the phone's share sheet into Instagram or WhatsApp. */
  async function share(url: string, caption: string) {
    // Instagram drops text that comes with a shared file, so the caption also goes on the clipboard.
    void navigator.clipboard.writeText(caption).catch(() => undefined);
    setBusy("share");
    try {
      let shared = file;
      if (!shared) {
        const blob = await (await fetch(url)).blob();
        shared = new File([blob], `post.${blob.type.split("/")[1] ?? "mp4"}`, { type: blob.type });
        setFile(shared);
      }
      if (!navigator.canShare({ files: [shared] })) throw new Error("Cannot share this file");
      await navigator.share({ files: [shared], text: caption });
      toast.success("Caption copied. Paste it when you post.");
    } catch (e) {
      const name = e instanceof DOMException ? e.name : "";
      // Fetching the file can outlast the tap that allowed sharing; the next tap is instant.
      if (name === "NotAllowedError") toast("Your post is ready. Tap Share again.");
      else if (name !== "AbortError") toast.error("Could not share. Download it instead.");
    } finally {
      setBusy(null);
    }
  }

  async function post(action: "EXPORTED" | "MARK_PUBLISHED") {
    setBusy(action);
    try {
      await api(`/api/brands/${brandId}/content/${contentId}/export`, {
        method: "POST",
        json: { action, platform: form.platform, postUrl: form.postUrl || undefined },
      });
      toast.success(
        action === "EXPORTED"
          ? "Marked as exported"
          : "Marked as published — attribution is now live",
      );
      setMarkOpen(false);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally {
      setBusy(null);
    }
  }

  if (error) {
    return (
      <Card className="border-amber-300/60 bg-amber-50/60 p-4 text-sm dark:bg-amber-900/10">
        <div className="font-medium">Export not ready</div>
        <p className="text-muted-foreground mt-1 text-xs">{error}</p>
      </Card>
    );
  }
  if (!pkg)
    return <Card className="text-muted-foreground p-4 text-sm">Preparing export package…</Card>;

  const video = pkg.media.find((m) => m.kind === "VIDEO") ?? pkg.media[0];
  const canShare = typeof navigator.canShare === "function";

  return (
    <Card className="p-4" data-testid="export-panel">
      <div className="flex items-center justify-between gap-2">
        <div className="text-sm font-semibold">Post it yourself</div>
        <Badge variant="secondary">Export-first</Badge>
      </div>
      <p className="text-muted-foreground mt-1 text-xs">
        Instagram API publishing needs Meta approval. Until then this path works today and keeps
        full attribution — the tracking link does the work, not the integration.
      </p>

      <div className="mt-3 space-y-2">
        {video && canShare ? (
          <Button
            className="w-full"
            onClick={() => share(video.url, pkg.captionWithLink)}
            loading={busy === "share"}
            data-testid="share-post"
          >
            <Share2 /> Share to Instagram or WhatsApp
          </Button>
        ) : null}
        {video ? (
          <Button
            asChild
            variant={canShare ? "outline" : "default"}
            className="w-full"
            data-testid="download-reel"
          >
            <a href={video.url} download>
              <Download /> Download Reel
            </a>
          </Button>
        ) : null}
        <Button
          variant="outline"
          className="w-full"
          onClick={() => copy(pkg.captionWithLink, "caption")}
          data-testid="copy-caption"
        >
          {copied === "caption" ? <Check /> : <Copy />} Copy caption + link
        </Button>
        <Button
          variant="outline"
          className="w-full"
          onClick={() => copy(pkg.trackingUrl, "link")}
          data-testid="copy-tracking-link"
        >
          {copied === "link" ? <Check /> : <Copy />} Copy tracking link only
        </Button>
        {pkg.coverImageUrl ? (
          <Button asChild variant="ghost" size="sm" className="w-full">
            <a href={pkg.coverImageUrl} download>
              <Download /> Cover image
            </a>
          </Button>
        ) : null}
      </div>

      <div className="bg-muted mt-3 rounded-lg p-3 text-xs">
        <div className="mb-1 font-medium">Caption to paste</div>
        <pre className="max-h-40 overflow-y-auto whitespace-pre-wrap break-words font-sans">
          {pkg.captionWithLink}
        </pre>
      </div>

      {pkg.recommendedPostingTime ? (
        <div className="text-muted-foreground mt-2 flex items-start gap-1.5 text-xs">
          <Clock className="mt-0.5 size-3.5 shrink-0" />
          <span>
            Best time so far: <b className="text-foreground">{pkg.recommendedPostingTime.label}</b>.{" "}
            {pkg.recommendedPostingTime.basis}
          </span>
        </div>
      ) : null}

      <ol className="text-muted-foreground mt-3 list-decimal space-y-1 pl-4 text-xs">
        {pkg.instructions.map((i) => (
          <li key={i}>{i}</li>
        ))}
      </ol>

      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <Button
          variant="outline"
          className="flex-1"
          onClick={() => post("EXPORTED")}
          loading={busy === "EXPORTED"}
          data-testid="mark-exported"
        >
          <Send /> Mark exported
        </Button>
        <Button
          className={cn("flex-1", alreadyPublished && "opacity-70")}
          onClick={() => setMarkOpen(true)}
          data-testid="open-mark-published"
        >
          <Check /> {alreadyPublished ? "Update post link" : "Mark as published"}
        </Button>
      </div>

      <Dialog open={markOpen} onOpenChange={setMarkOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Mark as published</DialogTitle>
            <DialogDescription>
              Confirm you posted it. Attribution starts from the tracking link, so this works even
              without a connected account.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Platform</Label>
              <Select
                value={form.platform}
                onChange={(e) => setForm({ ...form, platform: e.target.value })}
              >
                <option value="INSTAGRAM">Instagram</option>
                <option value="YOUTUBE">YouTube</option>
                <option value="FACEBOOK">Facebook</option>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Post link (optional)</Label>
              <Input
                value={form.postUrl}
                onChange={(e) => setForm({ ...form, postUrl: e.target.value })}
                placeholder="https://www.instagram.com/reel/..."
                data-testid="published-post-url"
              />
            </div>
            <Button
              className="w-full"
              onClick={() => post("MARK_PUBLISHED")}
              loading={busy === "MARK_PUBLISHED"}
              data-testid="confirm-mark-published"
            >
              <ExternalLink /> Confirm published
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
