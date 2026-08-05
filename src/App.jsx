import { useEffect, useMemo, useState } from "react";
import "./App.css";

const endpoints = {
  books: {
    list: "/books/0",
    create: "/create/book",
    edit: "/edit/book",
    remove: "/delete/book",
  },
  categories: {
    list: "/categories/0",
    create: "/create/category",
    edit: "/edit/category",
    remove: "/delete/category",
  },
  members: {
    list: "/users/0",
    create: "/create/user",
    edit: "/edit/user",
    remove: "/delete/user",
  },
  loans: {
    list: "/borrow_records/0",
    create: "/create/borrow_record",
    edit: "/edit/borrow_record",
    remove: "/delete/borrow_record",
  },
};


const titles = {
  books: "Books",
  categories: "Categories",
  members: "Members",
  loans: "Borrowing",
};
const icons = { books: "▤", categories: "◈", members: "◉", loans: "↗" };

async function request(path, options) {
  let token;
  try {
    token = JSON.parse(sessionStorage.getItem("library-auth"))?.token;
  } catch {
    // There is no valid saved session yet.
  }
  const headers = new Headers(options?.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const response = await fetch(
    `${import.meta.env.VITE_API_URL || ""}${path}`,
    { ...options, headers },
  );
  const body = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new Error(body.message || "Something went wrong. Please try again.");
  return body;
}

const initialPages = { books: 1, categories: 1, members: 1, loans: 1 };
const initialPagination = Object.fromEntries(
  Object.keys(initialPages).map((key) => [key, { page: 1, pages: 1, total: 0, has_next: false, has_prev: false }]),
);

async function loadCollections(pages, isStudent = false) {
  const results = await Promise.all(
    Object.entries(endpoints)
      .filter(([key]) => !isStudent || key !== "members")
      .map(async ([key, value]) => {
      const response = await request(`${value.list}?page=${pages[key]}&per_page=10`);
      return [key, response];
      }),
  );
  return {
    data: { members: [], ...Object.fromEntries(results.map(([key, response]) => [key, response.items])) },
    pagination: { ...initialPagination, ...Object.fromEntries(results.map(([key, response]) => [key, response.pagination])) },
  };
}

function Dashboard({ onLogout, user }) {
  const isStudent = String(user?.role || "").toLowerCase() === "student";
  const [section, setSection] = useState("books");
  const [data, setData] = useState({
    books: [],
    categories: [],
    members: [],
    loans: [],
  });
  const [pages, setPages] = useState(initialPages);
  const [pagination, setPagination] = useState(initialPagination);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [modal, setModal] = useState(null);

  const load = async (nextPages = pages) => {
    setLoading(true);
    setError("");
    try {
      const response = await loadCollections(nextPages, isStudent);
      setData(response.data);
      setPagination(response.pagination);
    } catch (err) {
      setError(`Could not reach the library API. ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCollections(initialPages, isStudent)
      .then((results) => {
        setData(results.data);
        setPagination(results.pagination);
      })
      .catch((err) =>
        setError(`Could not reach the library API. ${err.message}`),
      )
      .finally(() => setLoading(false));
  }, [isStudent]);

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const booksOnLoan = new Set(
    data.loans
      .filter((loan) => {
        if (!loan.return_date) return true;
        const rd = new Date(loan.return_date);
        rd.setHours(0, 0, 0, 0);
        return rd >= today; // still on loan if return date is today or later
      })
      .map((loan) => loan.book_id),
  );
  const filtered = useMemo(() => {
    const value = query.toLowerCase().trim();
    if (!value) return data[section];
    return data[section].filter((item) =>
      Object.values(item).some((entry) =>
        String(entry ?? "")
          .toLowerCase()
          .includes(value),
      ),
    );
  }, [data, section, query]);

  const save = async (values, item) => {
    const config = endpoints[section];
    const id =
      item?.record_id ?? item?.book_id ?? item?.category_id ?? item?.user_id
    try {
      await request(item ? `${config.edit}/${id}` : config.create, {
        method: item ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      setModal(null);
      setNotice(
        `${titles[section].slice(0, -1)} ${item ? "updated" : "added"} successfully.`,
      );
      const nextPages = { ...pages, [section]: 1 };
      setPages(nextPages);
      await load(nextPages);
    } catch (err) {
      setError(err.message);
    }
  };
  const remove = async (item) => {
    const id =
      item?.record_id ?? item.book_id ?? item.category_id ?? item.user_id;
    if (!window.confirm("Delete this item? This cannot be undone.")) return;
    try {
      await request(`${endpoints[section].remove}/${id}`, { method: "DELETE" });
      setNotice("Item deleted successfully.");
      await load();
    } catch (err) {
      setError(err.message);
    }
  };
  const changePage = async (direction) => {
    const nextPage = pages[section] + direction;
    if (nextPage < 1 || nextPage > pagination[section].pages) return;
    const nextPages = { ...pages, [section]: nextPage };
    setPages(nextPages);
    await load(nextPages);
  };

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark">L</span>
          <span>Leafline</span>
        </div>
        <p className="eyebrow">LIBRARY MANAGEMENT</p>
        <nav>
          {Object.keys(titles).filter((key) => !isStudent || key !== "members").map((key) => (
            <button
              key={key}
              className={section === key ? "nav-item active" : "nav-item"}
              onClick={() => {
                setSection(key);
                setQuery("");
              }}
            >
              <span>{icons[key]}</span>
              {titles[key]}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <span className="user-initial">
            {(user?.name || user?.email || "A").charAt(0).toUpperCase()}
          </span>
          <div>
            <strong>{user?.name || "Administrator"}</strong>
            <small>{user?.role || "Library staff"}</small>
          </div>
          <button className="logout-icon" type="button" onClick={onLogout} aria-label="Sign out" title="Sign out">↪</button>
        </div>
      </aside>
      <section className="content">
        <header>
          <div>
            <p className="eyebrow">LIBRARY / {titles[section].toUpperCase()}</p>
            <h1>{titles[section]}</h1>
            <p className="subtitle">
              {isStudent && section === "loans"
                ? "View your borrowing history."
                : section === "books"
                ? "A calm place to manage your collection."
                : `Manage library ${titles[section].toLowerCase()} in one place.`}
            </p>
          </div>
          {(!isStudent || section === "loans") && <button className="primary" onClick={() => setModal({})}>
            {section === "loans" && isStudent ? "+ Request book" : `+ Add ${titles[section].slice(0, -1)}`}
          </button>}
        </header>
        <div className="stats">
          <Stat
            label="Collection"
            value={pagination.books.total}
            note="books in catalog"
          />
          {(section === "books" || section === "loans") && (
            <Stat
              label="On loan"
              value={booksOnLoan.size}
              note="currently borrowed"
            />
          )}
          {!isStudent && <Stat
            label="Members"
            value={pagination.members.total}
            note="registered readers"
          />}
          <Stat
            label="Categories"
            value={pagination.categories.total}
            note="ways to explore"
          />
        </div>
        {error && (
          <div className="message error">
            {error}
            <button onClick={load}>Try again</button>
          </div>
        )}
        {notice && (
          <div className="message success">
            {notice}
            <button onClick={() => setNotice("")}>×</button>
          </div>
        )}
        <section className="panel">
          <div className="panel-top">
            <div>
              <h2>All {titles[section]}</h2>
              <span>
                {filtered.length} {filtered.length === 1 ? "item" : "items"}
              </span>
            </div>
            <label className="search">
              ⌕{" "}
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`Search ${titles[section].toLowerCase()}...`}
              />
            </label>
          </div>
          {loading ? (
            <div className="empty">Loading library data…</div>
          ) : (
            <DataTable
              section={section}
              items={filtered}
              books={data.books}
              members={data.members}
              categories={data.categories}
              booksOnLoan={booksOnLoan}
              showActions={!isStudent}
              currentUser={user}
              onEdit={setModal}
              onDelete={remove}
            />
          )}
          {!loading && (
            <div className="pagination-controls">
              <span>Page {pagination[section].page} of {pagination[section].pages || 1}</span>
              <div>
                <button className="secondary" onClick={() => changePage(-1)} disabled={!pagination[section].has_prev}>← Previous</button>
                <button className="primary" onClick={() => changePage(1)} disabled={!pagination[section].has_next}>Next →</button>
              </div>
            </div>
          )}
        </section>
      </section>
      {modal && (
        <ItemForm
          section={section}
          item={Object.keys(modal).length ? modal : null}
          data={data}
          currentUser={user}
          isStudent={isStudent}
          onClose={() => setModal(null)}
          onSave={save}
        />
      )}
    </main>
  );
}

function Stat({ label, value, note }) {
  return (
    <div className="stat">
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{note}</small>
    </div>
  );
}

function DataTable({
  section,
  items,
  books,
  members,
  categories,
  booksOnLoan,
  showActions,
  currentUser,
  onEdit,
  onDelete,
}) {
  const today = new Date();
  const labels = {
    books: ["Title", "Author", "Category", "Published", "Status"],
    categories: ["Name", "Description", "Books"],
    members: ["Member", "Email", "Role", "Status"],
    loans: ["Book", "Borrower", "Borrowed", "Returned", "Status"],
  };
  const book = (id) => books.find((entry) => entry.book_id === id);
  const member = (id) => members.find((entry) => entry.user_id === id);
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {labels[section].map((label) => (
              <th key={label}>{label}</th>
            ))}
            {showActions && <th />}
          </tr>
        </thead>
        <tbody>
          {items.map((item) => {
            // console.log("item", item);
            const cells =
              section === "books"
                ? [
                    <strong>{item.title}</strong>,
                    item.author,
                    item.category_name || "Uncategorized",
                    item.publication_year,
                    <Badge
                      key="s"
                      tone={booksOnLoan.has(item.book_id) ? "amber" : "green"}
                    >
                      {booksOnLoan.has(item.book_id) ? "On loan" : "Available"}
                    </Badge>,
                  ]
                : section === "categories"
                  ? [
                      <strong>{item.name}</strong>,
                      item.description || "—",
                      categories
                        .filter(
                          (category) =>
                            category.category_id === item.category_id,
                        )
                        .flatMap(() =>
                          books.filter(
                            (entry) => entry.category_id === item.category_id,
                          ),
                        ).length,
                    ]
                  : section === "members"
                    ? [
                        <strong>{item.name || "Unnamed member"}</strong>,
                        item.email,
                        item.role,
                        <Badge key="s" tone="green">
                          {item.status}
                        </Badge>,
                      ]
                    : [
                        <strong>
                          {book(item.book_id)?.title || `Book #${item.book_id}`}
                        </strong>,
                        member(item.user_id)?.name || currentUser?.name || currentUser?.email || `Member #${item.user_id}`,
                        item.borrow_date,
                        item.return_date || "—",
                        (() => {
                          const isReturned = item.return_date ? (() => {
                            const rd = new Date(item.return_date);
                            rd.setHours(0, 0, 0, 0);
                            return rd < today;
                          })() : false;
                          return (
                            <Badge key="s" tone={isReturned ? "green" : "amber"}>
                              {isReturned ? "Returned" : "Active"}
                            </Badge>
                          );
                        })(),
                      ];
            return (
              <tr
                key={
                  item.record_id ??
                  item.book_id ??
                  item.category_id ??
                  item.user_id
                }
              >
                {cells.map((cell, index) => (
                  <td key={index}>{cell}</td>
                ))}
                {showActions && <td className="actions">
                  <button onClick={() => onEdit(item)}>Edit</button>
                  <button onClick={() => onDelete(item)}>Delete</button>
                </td>}
              </tr>
            );
          })}
        </tbody>
      </table>
      {!items.length && (
        <div className="empty">No {titles[section].toLowerCase()} found.</div>
      )}
    </div>
  );
}
function Badge({ tone, children }) {
  return <span className={`badge ${tone}`}>{children}</span>;
}

function ItemForm({ section, item, data, currentUser, isStudent, onClose, onSave }) {
  const fields =
    section === "books"
      ? [
          ["title", "Title"],
          ["author", "Author"],
          ["publication_year", "Publication year", "number"],
          ["category_id", "Category", "categoryselect"],
        ]
      : section === "categories"
        ? [
            ["name", "Name"],
            ["description", "Description"],
          ]
        : section === "members"
          ? [
              ["first_name", "First name"],
              ["last_name", "Last name"],
              ["email", "Email", "email"],
              ["role", "Role", "select"],
              ["status", "Status", "select"],
              ["password", "Password", "password"],
              ["date_of_birth", "Date of birth", "date"],
              ["phone_number", "Phone number"],
              ["address", "Address"],
            ]
          : [
              ["book_id", "Book", "bookselect"],
              ["user_id", "Member", "memberselect"],
              ["borrow_date", "Borrow date", "date"],
              ["return_date", "Return date", "date"],
            ];
  const [values, setValues] = useState(() => ({
    ...item,
    publication_year: item?.publication_year || "",
    borrow_date: item?.borrow_date || new Date().toISOString().slice(0, 10),
    role: item?.role || "student",
    status: item?.status || "active",
    user_id: isStudent ? currentUser?.user_id : item?.user_id,
  }));
  const submit = (event) => {
    event.preventDefault();
    const payload = { ...values };
    if (section === "books") {
      payload.category_id = Number(payload.category_id);
      payload.publication_year = Number(payload.publication_year);
    }
    if (section === "loans") {
      payload.book_id = Number(payload.book_id);
      payload.user_id = isStudent ? currentUser.user_id : Number(payload.user_id);
      if (!payload.return_date) payload.return_date = null;
    }
    if (section === "members" && item) delete payload.password_hash;
    onSave(payload, item);
  };
  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <form
        className="modal"
        onSubmit={submit}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="modal-heading">
          <div>
            <p className="eyebrow">
              {item ? "EDIT" : "NEW"}{" "}
              {titles[section].slice(0, -1).toUpperCase()}
            </p>
            <h2>
              {item
                ? "Update details"
                : `Add a ${titles[section].slice(0, -1).toLowerCase()}`}
            </h2>
          </div>
          <button type="button" className="close" onClick={onClose}>
            ×
          </button>
        </div>
        <div className="form-grid">
          {fields.map(([name, label, type = "text"]) => (
            <label key={name}>
              {label}
              {type === "select" ? (
                <select
                  value={values[name] ?? ""}
                  required={name !== "status"}
                  onChange={(e) =>
                    setValues({ ...values, [name]: e.target.value })
                  }
                >
                  {name === "role" ? (
                    <>
                      <option value="student">Student</option>
                      <option value="librarian">Librarian</option>
                      <option value="admin">Admin</option>
                    </>
                  ) : (
                    <>
                      <option value="active">Active</option>
                      <option value="inactive">Inactive</option>
                    </>
                  )}
                </select>
              ) : type === "bookselect" ? (
                <select
                  required
                  value={values[name] ?? ""}
                  onChange={(e) =>
                    setValues({ ...values, [name]: e.target.value })
                  }
                >
                  <option value="">Select a book</option>
                  {data.books.map((entry) => (
                    <option key={entry.book_id} value={entry.book_id}>
                      {entry.title}
                    </option>
                  ))}
                </select>
              ) : type === "memberselect" ? (
                isStudent ? (
                  <>
                    <div className="readonly-value">
                      {currentUser?.name || currentUser?.email || "Current student"}
                    </div>
                    <input type="hidden" name="user_id" value={currentUser?.user_id || ""} />
                  </>
                ) : (
                  <select
                    required
                    value={values[name] ?? ""}
                    onChange={(e) =>
                      setValues({ ...values, [name]: e.target.value })
                    }
                  >
                    <option value="">Select a member</option>
                    {data.members.map((entry) => (
                      <option key={entry.user_id} value={entry.user_id}>
                        {entry.name || entry.email}
                      </option>
                    ))}
                  </select>
                )
              ) : name === "category_id" ? (
                <select
                  required
                  value={values[name] ?? ""}
                  onChange={(e) =>
                    setValues({ ...values, [name]: e.target.value })
                  }
                >
                  <option value="">Select a category</option>
                  {data.categories.map((entry) => (
                    <option key={entry.category_id} value={entry.category_id}>
                      {entry.name}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type={type}
                  value={values[name] ?? ""}
                  required={
                    ![
                      "description",
                      "return_date",
                      "address",
                      "phone_number",
                    ].includes(name)
                  }
                  onChange={(e) =>
                    setValues({ ...values, [name]: e.target.value })
                  }
                />
              )}
            </label>
          ))}
        </div>
        <div className="modal-actions">
          <button type="button" className="secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="primary">
            {item ? "Save changes" : "Add to library"}
          </button>
        </div>
      </form>
    </div>
  );
}

function Login({ onLogin, onRegister, notice }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      const result = await request("/auth/user", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      if (!result.token || !result.user) throw new Error("The server returned an incomplete login response.");
      sessionStorage.setItem("library-auth", JSON.stringify(result));
      onLogin(result.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return <main className="login-page">
    <section className="login-intro">
      <div className="brand"><span className="brand-mark">L</span><span>Leafline</span></div>
      <div><p className="eyebrow">LIBRARY MANAGEMENT SYSTEM</p><h1>A more thoughtful home for every book.</h1><p>Organise your collection, care for your readers, and keep every loan in view.</p></div>
      <small>© 2026 Leafline Library</small>
    </section>
    <section className="login-panel">
      <form className="login-form" onSubmit={submit}>
        <p className="eyebrow">WELCOME BACK</p><h2>Sign in to your library</h2><p className="login-copy">Enter your details to continue to the dashboard.</p>
        {notice && <div className="message success">{notice}</div>}
        {error && <div className="message error">{error}</div>}
        <label>Email address<input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@library.com" required /></label>
        <label>Password<input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Enter your password" required /></label>
        <button className="primary login-submit" disabled={submitting}>{submitting ? "Signing in…" : "Sign in"}</button>
        <p className="login-help">New to Leafline? <button type="button" className="text-button" onClick={onRegister}>Create an account</button></p>
      </form>
    </section>
  </main>;
}

function Register({ onLogin, onRegistered }) {
  const [values, setValues] = useState({ first_name: "", last_name: "", email: "", password: "", role: "student" });
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const update = (event) => setValues({ ...values, [event.target.name]: event.target.value });
  const submit = async (event) => {
    event.preventDefault();
    setSubmitting(true); setError("");
    try {
      await request("/register/user", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(values) });
      onRegistered();
    } catch (err) { setError(err.message); }
    finally { setSubmitting(false); }
  };
  return <main className="login-page">
    <section className="login-intro"><div className="brand"><span className="brand-mark">L</span><span>Leafline</span></div><div><p className="eyebrow">JOIN THE LIBRARY</p><h1>Every reader deserves a good place to begin.</h1><p>Create a reader account to start exploring the library collection.</p></div><small>© 2026 Leafline Library</small></section>
    <section className="login-panel"><form className="login-form" onSubmit={submit}>
      <p className="eyebrow">CREATE ACCOUNT</p><h2>Register for the library</h2><p className="login-copy">Choose the account type that best fits your library role.</p>
      {error && <div className="message error">{error}</div>}
      <div className="name-fields"><label>First name<input name="first_name" value={values.first_name} onChange={update} required /></label><label>Last name<input name="last_name" value={values.last_name} onChange={update} required /></label></div>
      <label>Email address<input name="email" type="email" autoComplete="email" value={values.email} onChange={update} placeholder="you@library.com" required /></label>
      <label>Account role<select name="role" value={values.role} onChange={update}><option value="student">Student</option><option value="librarian">Librarian</option></select></label>
      <label>Password<input name="password" type="password" autoComplete="new-password" value={values.password} onChange={update} placeholder="At least 8 characters" minLength="8" required /></label>
      <button className="primary login-submit" disabled={submitting}>{submitting ? "Creating account…" : "Create account"}</button>
      <p className="login-help">Already registered? <button type="button" className="text-button" onClick={onLogin}>Sign in</button></p>
    </form></section>
  </main>;
}

function App() {
  const [user, setUser] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem("library-auth"))?.user || null; } catch { return null; }
  });
  const [authPage, setAuthPage] = useState("login");
  const [authNotice, setAuthNotice] = useState("");
  const logout = () => {
    sessionStorage.removeItem("library-auth");
    setUser(null);
  };
  const showLogin = () => { setAuthNotice(""); setAuthPage("login"); };
  const registered = () => { setAuthNotice("Account created. You can sign in now."); setAuthPage("login"); };
  if (user) return <Dashboard user={user} onLogout={logout} />;
  return authPage === "register" ? <Register onLogin={showLogin} onRegistered={registered} /> : <Login onLogin={setUser} onRegister={() => setAuthPage("register")} notice={authNotice} />;
}

export default App;
