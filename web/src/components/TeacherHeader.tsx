import { useWide } from "../lib/hooks";
import { useWebT } from "../lib/webStrings";
import { Bell } from "./Bell";
import { LocaleToggle } from "./ui";

/** The top of a teacher tab: the page's title with one quiet action beside
 *  it. Phones get the brand line first; large screens have the top bar. */
export function TeacherHeader({ title, action }: { title: string; action?: React.ReactNode }) {
  const wide = useWide();
  const w = useWebT();
  return (
    <>
      {wide ? null : (
        <header className="tabheader gap-md">
          <span className="brand c-on-surface gap-sm">
            <img src="/mark.png" alt="" className="brand-mark" />
            <span className="t-subheading">Nexly</span>
            <span className="brand-tag">{w("teacherTag")}</span>
          </span>
          <span className="grow" />
          <LocaleToggle />
          <Bell />
        </header>
      )}
      <div className={wide ? "tabheader" : "tabheader sub"}>
        <h1 className="t-title">{title}</h1>
        {action}
      </div>
    </>
  );
}
