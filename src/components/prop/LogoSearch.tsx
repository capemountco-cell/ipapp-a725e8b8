/**
 * Drag a logo in; see the registered marks it resembles.
 *
 * Drop several, or a ZIP of them, and each gets its own search — because that
 * is what packing twenty logos into an archive asked for. `file-intent.ts`
 * decides what a drop is by reading the bytes, and `LogoRun` runs them.
 *
 * This file is the drop target and nothing else. The controls, the consent step
 * and the findings live in `LogoRun` / `LogoResults`, shared with the home
 * page's universal input so the two cannot disagree about what a logo search
 * costs or what it claims.
 */
import { useCallback, useRef, useState } from "react";
import { ImageUp, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Panel, SectionHeading } from "@/components/prop/primitives";
import { Drawing } from "@/components/prop/LogoResults";
import { LogoRun } from "@/components/prop/LogoRun";
import { cn } from "@/lib/utils";
import {
  ARCHIVE_LIMITS,
  DROP_ACCEPT,
  readDroppedFiles,
  type FileIntent,
} from "@/services/file-intent";
import { MAX_IMAGE_BYTES } from "@/services/live/logo-vision";

/** Thumbnails shown before the rest becomes a count. */
const SHOWN_THUMBS = 12;

export function LogoSearch() {
  const [dropped, setDropped] = useState<FileIntent | undefined>();
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const accept = useCallback(async (files: FileList | null) => {
    const list = files ? Array.from(files) : [];
    if (list.length === 0) return;
    setDropped(await readDroppedFiles(list));
  }, []);

  const images = dropped?.images ?? [];
  const problem = dropped && images.length === 0 ? dropped.reading : "";

  return (
    <Panel>
      <SectionHeading
        title="Check a logo against the register"
        hint="Drop an image and Bird finds registered marks classified under the same design elements. Drop several, or a ZIP of them, and each is searched on its own."
      />

      {/*
        A div with drag handlers and no keyboard role, deliberately. Dragging is
        a pointer-only gesture with no keyboard equivalent to expose, so giving
        this a button role would announce an interaction a keyboard user cannot
        perform. The real control is the button and file input inside it, which
        reach the same place.
      */}
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          void accept(event.dataTransfer.files);
        }}
        className={cn(
          "spring-snappy rounded-lg border border-dashed transition-colors",
          // Tall while empty, so the target is easy to hit; compact once images
          // are in, because the drop zone is no longer the thing to look at.
          images.length > 0 ? "p-3" : "p-6 text-center",
          dragging ? "border-primary bg-accent" : "border-border-strong",
        )}
      >
        {images.length > 0 ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              {images.slice(0, SHOWN_THUMBS).map((image, index) => (
                <Drawing
                  key={`${image.label}-${index}`}
                  src={image.preview}
                  alt={image.label}
                  className="size-14"
                />
              ))}
              {images.length > SHOWN_THUMBS ? (
                <span className="num text-xs text-muted-foreground">
                  +{images.length - SHOWN_THUMBS} more
                </span>
              ) : null}
            </div>
            {dropped?.reading ? (
              <p className="text-xs leading-relaxed text-muted-foreground">{dropped.reading}</p>
            ) : null}
            <Button type="button" size="sm" variant="ghost" onClick={() => setDropped(undefined)}>
              <X aria-hidden className="mr-1 size-3.5" />
              Choose different images
            </Button>
          </div>
        ) : (
          <>
            <ImageUp aria-hidden className="mx-auto size-7 text-muted-foreground" />
            <p className="mt-2 text-sm text-foreground">Drag a logo here, or</p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="mt-2"
              onClick={() => inputRef.current?.click()}
            >
              Choose images
            </Button>
            <p className="mt-2 text-xs text-muted-foreground">
              PNG, JPEG, GIF or WebP, up to{" "}
              <span className="num">{(MAX_IMAGE_BYTES / 1_000_000).toFixed(1)}</span> MB each — or a
              ZIP of up to <span className="num">{ARCHIVE_LIMITS.images}</span>, each searched
              separately.
            </p>
          </>
        )}
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={DROP_ACCEPT}
          className="sr-only"
          aria-label="Logo images to check"
          onChange={(event) => void accept(event.target.files)}
        />
      </div>

      {problem ? (
        <p className="mt-2 text-xs text-destructive" role="alert">
          {problem}
        </p>
      ) : null}

      {dropped ? <LogoRun dropped={dropped} /> : null}
    </Panel>
  );
}
