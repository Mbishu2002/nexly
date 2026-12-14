import { useState } from "react";
import { Link, useQueryState } from "../router";
import { useStore } from "../store";
import type { Role } from "../types";
import { UserActions } from "../actions";
import { Avatar, Empty, PageHead, Pill, RowLink, usePaged } from "../ui";

export const ROLE: Record<Role, string> = { learner: "Learner", teacher: "Teacher", admin: "Admin" };

type Filter = Role | "all" | "suspended";

export function Users() {
  const { state } = useStore();
  const [q, setQ] = useState("");
  const [role, setRole] = useQueryState<Filter>("role", "all");

  const needle = q.trim().toLowerCase();
  const rows = state.users.filter(
    (u) =>
      (role === "all" || (role === "suspended" ? u.suspended : u.role === role)) &&
      (!needle || u.name.toLowerCase().includes(needle) || u.email.includes(needle) || u.city.toLowerCase().includes(needle)),
  );
  const { rows: page, pager } = usePaged(rows, `${role}-${needle}`);

  return (
    <div className="page">
      <PageHead title="Users" lead="Everyone with an account. Suspending someone signs them out and stops new bookings and messages." />
      <div className="toolbar">
        <label className="search">
          <span className="sr">Search users</span>
          <input type="search" placeholder="Name, email or city" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <div className="chips" role="group" aria-label="Filter">
          {(["all", "learner", "teacher", "suspended"] as const).map((r) => (
            <button key={r} type="button" className={`chip${role === r ? " on" : ""}`} aria-pressed={role === r} onClick={() => setRole(r)}>
              {r === "all" ? "Everyone" : r === "suspended" ? "Suspended" : `${ROLE[r]}s`}
            </button>
          ))}
        </div>
      </div>

      <div className="card table-card fill">
        {rows.length === 0 ? (
          <Empty>No one matches.</Empty>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">Role</th>
                  <th scope="col">City</th>
                  <th scope="col" className="num">Lessons</th>
                  <th scope="col">Joined</th>
                  <th scope="col">Status</th>
                  <th scope="col"><span className="sr">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {page.map((u) => (
                  <RowLink key={u.id} to={`/users/${u.id}`}>
                    <th scope="row">
                      <span className="person">
                        <Avatar name={u.name} size="sm" />
                        <span>
                          <Link to={`/users/${u.id}`} className="row-title">{u.name}</Link>
                          <span className="muted small block">{u.email}</span>
                        </span>
                      </span>
                    </th>
                    <td>{ROLE[u.role]}</td>
                    <td>{u.city}</td>
                    <td className="num">{u.lessons}</td>
                    <td className="nowrap">{new Date(u.joinedAt).toLocaleDateString("en-GB", { month: "short", year: "numeric" })}</td>
                    <td>{u.suspended ? <Pill tone="bad">Suspended</Pill> : <Pill tone="ok">Active</Pill>}</td>
                    <td className="actions-cell"><UserActions user={u} /></td>
                  </RowLink>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {pager}
      </div>
    </div>
  );
}
