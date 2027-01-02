"use client";

import { useEffect, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { ImageIcon, Loader2, Maximize2, X, AlertCircle } from "lucide-react";
import {
  fetchFeedbackAttachmentObjectUrl,
  formatBytes,
  type FeedbackAttachmentItem,
} from "@/lib/feedback-api";

interface PrivateAttachmentGalleryProps {
  feedbackId: number;
  attachments: FeedbackAttachmentItem[];
}

interface LoadedAsset {
  url?: string;
  loading: boolean;
  error?: string;
}

export function PrivateAttachmentGallery({
  feedbackId,
  attachments,
}: PrivateAttachmentGalleryProps) {
  const [assets, setAssets] = useState<Record<number, LoadedAsset>>({});
  const [lightboxItem, setLightboxItem] = useState<FeedbackAttachmentItem | null>(null);

  useEffect(() => {
    if (!attachments.length) return;

    let cancelled = false;
    const createdUrls: string[] = [];

    attachments.forEach((att) => {
      setAssets((prev) => ({
        ...prev,
        [att.id]: { loading: true },
      }));

      fetchFeedbackAttachmentObjectUrl(feedbackId, att.id)
        .then((url) => {
          if (cancelled) {
            URL.revokeObjectURL(url);
            return;
          }
          createdUrls.push(url);
          setAssets((prev) => ({
            ...prev,
            [att.id]: { url, loading: false },
          }));
        })
        .catch(() => {
          if (cancelled) return;
          setAssets((prev) => ({
            ...prev,
            [att.id]: { loading: false, error: "تعذر تحميل الصورة" },
          }));
        });
    });

    return () => {
      cancelled = true;
      createdUrls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [feedbackId, attachments]);

  if (!attachments.length) {
    return (
      <p className="text-xs text-[var(--mq-text-muted)] dark:text-[var(--mq-steel)]">
        لا توجد مرفقات لهذا البلاغ.
      </p>
    );
  }

  const activeLightboxUrl = lightboxItem ? assets[lightboxItem.id]?.url : undefined;

  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {attachments.map((att) => {
          const state = assets[att.id];
          return (
            <button
              key={att.id}
              type="button"
              onClick={() => {
                if (state?.url) setLightboxItem(att);
              }}
              disabled={!state?.url}
              className="group relative flex flex-col overflow-hidden rounded-[8px] border border-slate-200 bg-[var(--mq-canvas)] text-start transition-colors hover:border-[var(--mq-pine)]/40 focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)] focus-visible:outline-offset-[3px] disabled:cursor-default dark:border-[var(--mq-steel)]/20 dark:bg-[var(--mq-graphite)] dark:hover:border-[var(--mq-emerald)]/40"
            >
              <div className="relative flex aspect-video w-full items-center justify-center overflow-hidden bg-slate-100 dark:bg-[var(--mq-obsidian)]">
                {state?.loading && (
                  <Loader2
                    className="h-5 w-5 animate-spin text-[var(--mq-pine)] dark:text-[var(--mq-emerald)]"
                    strokeWidth={1.75}
                  />
                )}
                {!state?.loading && state?.error && (
                  <div className="flex flex-col items-center gap-1 px-2 text-center text-xs text-rose-700 dark:text-rose-300">
                    <AlertCircle className="h-4 w-4" strokeWidth={1.75} />
                    <span>{state.error}</span>
                  </div>
                )}
                {!state?.loading && state?.url && (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={state.url}
                      alt={att.original_name}
                      className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                    />
                    <span className="absolute inset-0 flex items-center justify-center bg-[var(--mq-obsidian)]/40 opacity-0 transition-opacity duration-150 group-hover:opacity-100">
                      <Maximize2 className="h-5 w-5 text-white" strokeWidth={1.75} />
                    </span>
                  </>
                )}
                {!state && (
                  <ImageIcon className="h-5 w-5 text-[var(--mq-muted)]" strokeWidth={1.75} />
                )}
              </div>
              <div className="flex items-center justify-between gap-2 px-2.5 py-2">
                <span className="truncate text-xs font-medium text-[var(--mq-text)] dark:text-[var(--mq-canvas)]">
                  {att.original_name}
                </span>
                <span
                  dir="ltr"
                  className="shrink-0 font-inter text-[11px] text-[var(--mq-text-muted)] tabular-nums dark:text-[var(--mq-steel)]"
                >
                  {formatBytes(att.size_bytes)}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      <Dialog.Root
        open={Boolean(lightboxItem)}
        onOpenChange={(open) => {
          if (!open) setLightboxItem(null);
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-[70] bg-[var(--mq-obsidian)]/85 backdrop-blur-xs" />
          <Dialog.Content className="fixed inset-4 z-[80] m-auto flex max-h-[90dvh] max-w-4xl flex-col overflow-hidden rounded-[12px] border border-[var(--mq-steel)]/25 bg-[var(--mq-obsidian)] p-4 text-[var(--mq-canvas)] focus:outline-none">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <Dialog.Title className="truncate text-sm font-bold text-[var(--mq-canvas)]">
                  {lightboxItem?.original_name}
                </Dialog.Title>
                <Dialog.Description className="mt-0.5 flex items-center gap-2 font-inter text-xs text-[var(--mq-steel)] tabular-nums" dir="ltr">
                  {lightboxItem && <span>{formatBytes(lightboxItem.size_bytes)}</span>}
                  {lightboxItem?.width && lightboxItem?.height && (
                    <span>
                      {lightboxItem.width}×{lightboxItem.height}
                    </span>
                  )}
                  {lightboxItem?.mime_type && <span>{lightboxItem.mime_type}</span>}
                </Dialog.Description>
              </div>
              <Dialog.Close
                className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-[8px] border border-[var(--mq-steel)]/25 bg-[var(--mq-surface)] text-[var(--mq-canvas)] transition-colors hover:bg-[var(--mq-elevated)] focus-visible:outline-2 focus-visible:outline-[var(--mq-emerald)] focus-visible:outline-offset-[3px]"
                aria-label="إغلاق المعاينة"
              >
                <X className="h-5 w-5" strokeWidth={1.75} />
              </Dialog.Close>
            </div>
            <div className="flex flex-1 items-center justify-center overflow-auto rounded-[8px] bg-black/40 p-2">
              {activeLightboxUrl && (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={activeLightboxUrl}
                  alt={lightboxItem?.original_name || "مرفق البلاغ"}
                  className="max-h-[72dvh] w-auto rounded-[4px] object-contain"
                />
              )}
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
