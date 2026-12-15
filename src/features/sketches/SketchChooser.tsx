import type { ReactNode } from "react";
import { Button, Disclosure } from "@/ui";
import { GlobalBanner } from "@/features/jobs";
import type { SketchResult } from "@/lib/api/types";
import { SketchCard } from "./SketchCard";
import { styleTitle } from "./copy";
import styles from "./Sketches.module.css";
import { useState } from "react";

export function SketchChooser({
  result,
  selectedId,
  onSelect,
  remainingToday,
  busy,
  onRegenerate,
  onConvert,
  onRefreshImage,
  vectorOptions,
}: {
  result: SketchResult;
  selectedId: string | null;
  onSelect: (id: string) => void;
  remainingToday: number | null;
  busy: boolean;
  onRegenerate: () => void;
  onConvert: () => void;
  onRefreshImage: (optionId: string) => Promise<string | null>;
  vectorOptions: ReactNode;
}) {
  const [optionsOpen, setOptionsOpen] = useState(false);
  const selected = result.options.find((o) => o.id === selectedId);
  const n = result.options.length;
  return (
    <>
      <div className={styles.head}>
        <div>
          <p className="eyebrow">Step 2 of 3</p>
          <h1 className="h1">Choose a flat sketch</h1>
          <p className="lead" style={{ margin: 0 }}>
            {n} style{n === 1 ? "" : "s"} drawn from your photo. Pick one to
            convert into an editable vector.
          </p>
        </div>
        <span className="spacer" />
        <Button
          variant="secondary"
          size="sm"
          icon="refresh"
          disabled={busy}
          onClick={onRegenerate}
        >
          Regenerate
          {remainingToday !== null ? (
            <span className="small muted">· {remainingToday} left today</span>
          ) : null}
        </Button>
      </div>
      <GlobalBanner />
      <fieldset className={styles.cards}>
        <legend className="sr">Flat sketch options</legend>
        {result.options.map((o) => (
          <SketchCard
            key={`${o.id}:${o.image_url}`}
            option={o}
            checked={selectedId === o.id}
            onSelect={() => onSelect(o.id)}
            onImageError={() => onRefreshImage(o.id)}
          />
        ))}
      </fieldset>
      {result.failed_styles.map((s) => (
        <p key={s} className={`small muted ${styles.note}`}>
          We couldn&apos;t draw the {styleTitle(s)} style this time.
        </p>
      ))}
      <Disclosure
        className="sec"
        open={optionsOpen}
        onToggle={setOptionsOpen}
        summary="Vector options"
      >
        {vectorOptions}
      </Disclosure>
      <div className={styles.cta}>
        <span className="small muted">
          {selected
            ? `${styleTitle(selected.style)} selected`
            : "Select a sketch to continue"}
        </span>
        <Button
          variant="primary"
          icon="polyline"
          disabled={!selected || busy}
          onClick={onConvert}
        >
          Convert to vector
        </Button>
      </div>
    </>
  );
}
