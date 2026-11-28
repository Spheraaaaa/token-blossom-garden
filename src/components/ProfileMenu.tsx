import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ChevronDown, LogOut, User } from "lucide-react";
import { PROFILE_TABS, profileTabFromSearch, profileTabPath } from "@/config/profileTabs";

interface ProfileMenuProps {
  login: string;
  onLogout: () => void;
}

// Long enough to cross the gap between the button and the menu without it closing
const CLOSE_DELAY_MS = 150;

const itemClass =
  "flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors";

/**
 * The profile button in the header. Clicking it opens the profile; pointing at it
 * (or reaching it with the keyboard) opens a menu of the account sections.
 */
export const ProfileMenu = ({ login, onLogout }: ProfileMenuProps) => {
  const [open, setOpen] = useState(false);
  const closeTimer = useRef<number>();
  const location = useLocation();

  const activeTab = location.pathname === "/profile" ? profileTabFromSearch(location.search) : null;

  const cancelClose = () => window.clearTimeout(closeTimer.current);
  const openNow = () => {
    cancelClose();
    setOpen(true);
  };
  const closeSoon = () => {
    cancelClose();
    closeTimer.current = window.setTimeout(() => setOpen(false), CLOSE_DELAY_MS);
  };

  useEffect(() => () => window.clearTimeout(closeTimer.current), []);

  // Choosing a section navigates: the menu has done its job
  useEffect(() => {
    setOpen(false);
  }, [location.pathname, location.search]);

  return (
    <div
      className="relative"
      onMouseEnter={openNow}
      onMouseLeave={closeSoon}
      onFocus={openNow}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) closeSoon();
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") setOpen(false);
      }}
    >
      <Link
        to="/profile"
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls="profile-menu"
        className="btn-brand inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-medium"
      >
        <User className="h-4 w-4" aria-hidden="true" />
        {login}
        <ChevronDown
          className={`-mr-1 h-4 w-4 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
      </Link>

      {/* The top padding bridges the gap to the button so the pointer never leaves the menu on the way down */}
      <div
        id="profile-menu"
        className={`absolute right-0 top-full z-50 w-60 pt-2 transition-[opacity,transform,visibility] duration-200 ${
          open ? "visible translate-y-0 opacity-100" : "invisible -translate-y-1 opacity-0"
        }`}
      >
        <div className="rounded-2xl border border-border bg-popover p-1.5 shadow-xl shadow-black/40">
          <nav aria-label="Account">
            <ul className="space-y-0.5">
              {PROFILE_TABS.map(({ value, label, icon: Icon }) => (
                <li key={value}>
                  <Link
                    to={profileTabPath(value)}
                    aria-current={activeTab === value ? "page" : undefined}
                    className={`${itemClass} ${
                      activeTab === value
                        ? "bg-primary/10 text-primary"
                        : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <div className="my-1.5 h-px bg-border" />

          <button
            type="button"
            onClick={onLogout}
            className={`${itemClass} text-red-400 hover:bg-red-500/10 hover:text-red-300`}
          >
            <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
            Log out
          </button>
        </div>
      </div>
    </div>
  );
};
