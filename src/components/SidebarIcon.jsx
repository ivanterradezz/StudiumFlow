const artwork = {
  dashboard: (
    <>
      <rect className="icon-wash" x="3" y="3" width="7" height="8" rx="2" />
      <rect x="14" y="3" width="7" height="5" rx="2" />
      <rect x="3" y="15" width="7" height="6" rx="2" />
      <rect className="icon-wash" x="14" y="12" width="7" height="9" rx="2" />
    </>
  ),
  tasks: (
    <>
      <rect className="icon-wash" x="4" y="4" width="16" height="17" rx="3" />
      <path d="M9 3h6v4H9zM8 16l2 2 6-6" />
    </>
  ),
  calendar: (
    <>
      <rect className="icon-wash" x="3" y="5" width="18" height="16" rx="3" />
      <path d="M7 3v4m10-4v4M3 10h18" />
      <path className="icon-detail" d="M8 14h2m4 0h2m-8 4h2" />
    </>
  ),
  subjects: (
    <>
      <path
        className="icon-wash"
        d="M12 6C9 3 5 3 2 4v15c3-1 7-1 10 2 3-3 7-3 10-2V4c-3-1-7-1-10 2Z"
      />
      <path d="M12 6v15M5 8l4 1m6 0 4-1M5 12l4 1m6 0 4-1" />
    </>
  ),
  focus: (
    <>
      <circle className="icon-wash" cx="12" cy="13" r="8" />
      <path d="M9 2h6m-3 0v3m6 1 2-2" />
      <path className="icon-hand" d="M12 9v4l3 2" />
    </>
  ),
  settings: (
    <>
      <path
        className="icon-wash"
        d="m9 3-1 3-3 1-2 3 2 2-1 4 3 2 3-1 2 4 3-1 1-3 4-1 1-3-3-2 1-3-3-2-3 1-1-3Z"
      />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
};

export default function SidebarIcon({ name }) {
  return (
    <svg
      className={`sidebar-icon icon-${name}`}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {artwork[name]}
    </svg>
  );
}
