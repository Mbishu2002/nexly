/* Placeholders shaped like the content on its way, so nothing jumps when it
 * lands. Mirrors frontend/components/Skeleton.tsx. */

import { useI18n } from "../lib/i18n";

export type SkeletonShape = "rows" | "chips" | "detail" | "form" | "chat" | "figures" | "days" | "text";

const Bar = ({ w, h = 14 }: { w: string | number; h?: number }) => <span className="sk" style={{ width: w, height: h }} />;

const Rows = ({ n }: { n: number }) => (
  <>
    {Array.from({ length: n }, (_, i) => (
      <span key={i} className="sk-row">
        <span className="sk sk-lead" />
        <span className="sk-lines">
          <Bar w={i % 2 ? "38%" : "48%"} h={16} />
          <Bar w={i % 2 ? "72%" : "60%"} />
        </span>
      </span>
    ))}
  </>
);

const Text = () => (
  <span className="sk-lines">
    <Bar w="100%" />
    <Bar w="92%" />
    <Bar w="64%" />
  </span>
);

function shapeOf(shape: SkeletonShape) {
  switch (shape) {
    case "rows":
      return <Rows n={4} />;
    case "chips":
      return <span className="sk-inline">{[72, 96, 84, 110].map((w) => <span key={w} className="sk sk-pill" style={{ width: w }} />)}</span>;
    case "days":
      return <span className="sk-inline">{[0, 1, 2, 3, 4].map((i) => <span key={i} className="sk sk-day" />)}</span>;
    case "chat":
      return <>{["58%", "42%", "66%", "36%"].map((w, i) => <span key={w} className={`sk sk-bubble${i % 2 ? " me" : ""}`} style={{ width: w }} />)}</>;
    case "figures":
      return (
        <>
          <Bar w={140} />
          <Bar w={220} h={40} />
          <Rows n={3} />
        </>
      );
    case "form":
      return <>{[0, 1, 2].map((i) => <span key={i} className="sk-lines"><Bar w={120} /><span className="sk sk-input" /></span>)}</>;
    case "text":
      return <Text />;
    case "detail":
      return (
        <>
          <span className="sk-row">
            <span className="sk sk-lead sk-lead-lg" />
            <span className="sk-lines">
              <Bar w="52%" h={26} />
              <Bar w="34%" />
            </span>
          </span>
          <Text />
          <Rows n={2} />
        </>
      );
  }
}

export function Skeleton({ shape = "rows", page = false }: { shape?: SkeletonShape; /** Stands in for a whole page: adds its gutters. */ page?: boolean }) {
  const { t } = useI18n();
  return (
    <div className={`skeleton${page ? " content" : ""}`} role="status">
      <span className="sr">{t("common", "loading")}</span>
      <div className="sk-body" aria-hidden="true">{shapeOf(shape)}</div>
    </div>
  );
}
