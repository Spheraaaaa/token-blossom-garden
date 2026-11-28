
import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Menu, X, User, Search } from "lucide-react";
import { useSecureAuth } from "@/hooks/useSecureAuth";
import { useIsMobile } from "@/hooks/use-mobile";
import { BrandLogo } from "@/components/BrandLogo";
import { ProfileMenu } from "@/components/ProfileMenu";
import { notifications } from "@/utils/notifications";

export const Header = () => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, signOut } = useSecureAuth();
  const isMobile = useIsMobile();

  const isActive = (path: string) => {
    return location.pathname === path;
  };

  const handleLogout = async () => {
    try {
      await signOut();
      notifications.success.logout();
      navigate("/");
    } catch (error) {
      notifications.error.signOutFailed(error);
    }
  };

  // Add scroll detection for header styling - optimized to prevent reflows
  useEffect(() => {
    let ticking = false;
    
    const handleScroll = () => {
      if (!ticking) {
        requestAnimationFrame(() => {
          const shouldBeScrolled = window.scrollY > 20;
          if (shouldBeScrolled !== scrolled) {
            setScrolled(shouldBeScrolled);
          }
          ticking = false;
        });
        ticking = true;
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [scrolled]);

  const navLinks = [
    { path: "/", label: "Home" },
    { path: "/marketplace", label: "Marketplace" },
    { path: "/collections", label: "Collections" },
  ];

  return (
    <header 
      className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
        scrolled 
          ? 'bg-card/95 backdrop-blur-xl border-b border-border/20 py-3 shadow-sm' 
          : 'bg-card/90 backdrop-blur-xl border-b border-border/10 py-4'
      }`}
    >
      <div className="container mx-auto px-4">
        <div className="flex items-center justify-between h-12 md:h-14">
          {/* Logo */}
          <Link to="/" className="flex items-center group" aria-label="PureNFT home">
            <BrandLogo />
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden md:flex items-center space-x-8">
            {navLinks.map((link) => (
              <Link 
                key={link.path}
                to={link.path} 
                className={`text-sm font-medium transition-colors duration-200 ${
                  isActive(link.path) ? 'text-primary' : 'text-foreground/70 hover:text-foreground'
                }`}
              >
                {link.label}
              </Link>
            ))}

            {/* Profile menu / Login button */}
            {user ? (
              <ProfileMenu login={user.user_metadata.login || 'ADMIN'} onLogout={handleLogout} />
            ) : (
              <Link to="/login">
                <Button variant="outline" className="font-medium px-4 py-2 rounded-xl border-border/30 hover:bg-primary/10 hover:border-primary/30 transition-all duration-200">
                  <User className="w-4 h-4 mr-2" />
                  Login
                </Button>
              </Link>
            )}
          </nav>

          {/* Mobile Menu Button */}
          <button
            className="md:hidden relative p-2 rounded-lg border border-border/30 hover:bg-muted/50 transition-colors duration-200 w-10 h-10 flex items-center justify-center"
            onClick={() => setIsMenuOpen(!isMenuOpen)}
            aria-label="Toggle mobile menu"
          >
            <X className={`text-foreground w-5 h-5 absolute inset-0 m-auto transition-all duration-200 ${
              isMenuOpen ? 'opacity-100 rotate-0 scale-100' : 'opacity-0 rotate-90 scale-75'
            }`} />
            <Menu className={`text-foreground w-5 h-5 absolute inset-0 m-auto transition-all duration-200 ${
              isMenuOpen ? 'opacity-0 -rotate-90 scale-75' : 'opacity-100 rotate-0 scale-100'
            }`} />
          </button>
        </div>
      </div>

      {/* Mobile Menu */}
      <div className={`md:hidden absolute top-full left-0 right-0 bg-card/95 backdrop-blur-xl border-b border-border/20 transition-all duration-300 overflow-hidden shadow-lg ${
        isMenuOpen 
          ? 'max-h-[400px] opacity-100 pointer-events-auto translate-y-0' 
          : 'max-h-0 opacity-0 pointer-events-none -translate-y-2'
      }`}>
        <div className="container mx-auto px-4 py-4">
          {/* Mobile Navigation */}
          <nav className="flex flex-col space-y-2">
            {navLinks.map((link) => (
              <Link 
                key={link.path}
                to={link.path} 
                className={`text-base py-3 px-4 rounded-xl transition-colors duration-200 ${
                  isActive(link.path) 
                    ? 'bg-primary/10 text-primary font-semibold border border-primary/20'
                    : 'hover:bg-muted/50 font-medium text-foreground/80'
                }`}
                onClick={() => setIsMenuOpen(false)}
              >
                {link.label}
              </Link>
            ))}
            
            <div className="h-px bg-border/30 my-3 mx-2"></div>
            
            {/* Mobile Profile/Login Button */}
            {user ? (
              <Link to="/profile" onClick={() => setIsMenuOpen(false)}>
                <Button className="btn-brand w-full font-medium py-3 rounded-xl">
                  <User className="w-4 h-4 mr-2" />
                  {user.user_metadata.login || 'ADMIN'}
                </Button>
              </Link>
            ) : (
              <Link to="/login" onClick={() => setIsMenuOpen(false)}>
                <Button variant="outline" className="w-full font-medium py-3 rounded-xl border-border/30 hover:bg-primary/10 hover:border-primary/30">
                  <User className="w-4 h-4 mr-2" />
                  Login
                </Button>
              </Link>
            )}
          </nav>
        </div>
      </div>
    </header>
  );
};
