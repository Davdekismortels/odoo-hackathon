import { Link, useNavigate, useLocation } from "react-router-dom";
import { useAuthStore } from "../../store/auth.store";
import { useState, useEffect, useRef } from "react";
import { Globe } from "lucide-react";

const NAV_LINKS = [
  { to: "/", label: "Home" },
  { to: "/dashboard", label: "Dashboard" },
  { to: "/trips", label: "My Trips" },
  { to: "/explore", label: "Explore" },
];

export function Navbar() {
  const { user, isAuthenticated, logout } = useAuthStore();
  const navigate = useNavigate();
  const location = useLocation();
  const [openForPath, setOpenForPath] = useState<string | null>(null);
  const menuOpen = openForPath === location.pathname;
  const menuRef = useRef<HTMLDivElement>(null);

  // Close dropdown on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setOpenForPath(null);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const handleLogout = async () => { await logout(); navigate("/login"); };
  const initials = user?.fullName?.charAt(0).toUpperCase() ?? "U";

  return (
    <nav className="navbar" role="navigation" aria-label="Main navigation">
      <div className="navbar-inner">
        {/* Logo */}
        <Link to="/" className="navbar-logo">
          <Globe size={24} className="navbar-logo-icon" />
          <span className="navbar-logo-text">Traveloop</span>
        </Link>

        {isAuthenticated ? (
          <div className="navbar-actions">
            {NAV_LINKS.map((link) => {
              const isActive =
                link.to === "/"
                  ? location.pathname === "/"
                  : location.pathname.startsWith(link.to);
              return (
                <Link
                  key={link.to}
                  to={link.to}
                  className={`nav-link${isActive ? " nav-link--active" : ""}`}
                >
                  {link.label}
                </Link>
              );
            })}

            {/* Avatar dropdown */}
            <div className="avatar-menu" ref={menuRef}>
              <button className="avatar-btn" onClick={() => setOpenForPath((p) => (p === location.pathname ? null : location.pathname))}
                aria-label="User menu" aria-expanded={menuOpen} aria-haspopup="true">
                <span className="avatar-initials">{initials}</span>
              </button>

              {menuOpen && (
                <div className="avatar-dropdown" role="menu">
                  <p className="avatar-name">{user?.fullName}</p>
                  <p className="avatar-email">{user?.email}</p>
                  <hr className="dropdown-divider" />
                  {user?.role === "admin" && (
                    <Link to="/admin" className="dropdown-item" role="menuitem" onClick={() => setOpenForPath(null)}>
                      Admin panel
                    </Link>
                  )}
                  <Link to="/profile" className="dropdown-item" role="menuitem" onClick={() => setOpenForPath(null)}>
                    Profile &amp; Settings
                  </Link>
                  <button className="dropdown-item dropdown-item--danger" role="menuitem" onClick={handleLogout}>
                    Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="navbar-actions">
            <Link
              to="/"
              className={`nav-link${location.pathname === "/" ? " nav-link--active" : ""}`}
            >
              Home
            </Link>
            <Link to="/login" className="btn btn-ghost">Sign in</Link>
            <Link to="/signup" className="btn btn-primary">Get started</Link>
          </div>
        )}
      </div>
    </nav>
  );
}
