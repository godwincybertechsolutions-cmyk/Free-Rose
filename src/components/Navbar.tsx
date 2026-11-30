import React from 'react';
import { Link, NavLink } from 'react-router-dom';
import { ShoppingBag, Ruler, Sparkles, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import freeRoseLogo from '../Public/assets/Logo/Free Rose — Concept A_ Unbound wordmark-Photoroom.png';

interface NavbarProps {
  cartCount: number;
  onOpenCart: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({ cartCount, onOpenCart }) => {
  const { user, profile } = useAuth();

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `hover:text-white transition-colors whitespace-nowrap shrink-0 py-1 border-b ${
      isActive ? 'text-white border-white' : 'border-transparent'
    }`;

  return (
    <header className="sticky top-0 z-40 w-full bg-black/90 backdrop-blur-md border-b border-zinc-800 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between gap-4 sm:gap-8">
        {/* Zone 1: Brand Wordmark / Logo */}
        <Link
          to="/"
          className="text-left group flex items-center gap-3 focus:outline-none"
          aria-label="Free Rose Home"
        >
          <img
            src={freeRoseLogo}
            alt="Free Rose"
            className="h-10 sm:h-12 w-auto object-contain invert brightness-200 transition-all duration-300 group-hover:opacity-80"
            style={{ filter: 'invert(1) brightness(2)' }}
          />
          <span className="hidden sm:inline-block text-[10px] tracking-[0.3em] uppercase text-zinc-500 font-technical border-l border-zinc-800 pl-3">
            Apparel
          </span>
        </Link>

        {/* Zone 2: Multipage Navigation Links */}
        <nav className="hidden md:flex items-center gap-7 text-xs font-medium tracking-[0.18em] uppercase text-zinc-400">
          <NavLink to="/collections" className={navLinkClass}>
            Collections
          </NavLink>

          <NavLink
            to="/custom-apparel"
            className={({ isActive }) =>
              `hover:text-white transition-colors whitespace-nowrap shrink-0 py-1 border-b flex items-center gap-1.5 ${
                isActive ? 'text-white border-white' : 'border-transparent'
              }`
            }
          >
            <Sparkles className="w-3 h-3 text-zinc-400" />
            <span>Custom Apparel</span>
          </NavLink>

<<<<<<< HEAD
          <NavLink to="/lookbook" className={navLinkClass}>
            Lookbook
          </NavLink>
=======
>>>>>>> 4f9773030ec2c7bf35cb1c302221099358e8ae34
        </nav>

        {/* Zone 3: Sizing Matrix, Member Auth & Bag Action */}
        <div className="flex items-center gap-2.5 sm:gap-3.5 shrink-0">
          <NavLink
            to="/sizing"
            className={({ isActive }) =>
              `hidden lg:flex items-center gap-2 text-xs tracking-wider uppercase transition-colors py-2 px-3 border rounded-none ${
                isActive
                  ? 'border-white bg-zinc-900 text-white'
                  : 'border-zinc-800 text-zinc-400 hover:text-white hover:border-zinc-700'
              }`
            }
            title="Luxury Sizing & Measurements (S to XL)"
          >
            <Ruler className="w-3.5 h-3.5" />
            <span className="font-technical text-[11px]">Size Matrix</span>
          </NavLink>

          <Link
            to={user ? '/account' : '/auth'}
            className="flex items-center gap-2 text-xs tracking-wider uppercase transition-colors py-2 px-3 border border-zinc-800 text-zinc-300 hover:text-white hover:border-zinc-600"
            title={user ? 'Member Dossier & Orders' : 'Sign In or Create Account'}
          >
            <User className="w-3.5 h-3.5" />
            <span className="font-technical text-[11px] hidden sm:inline max-w-[110px] truncate">
              {user ? profile?.full_name || 'Account' : 'Sign In'}
            </span>
          </Link>

          <button
            onClick={onOpenCart}
            className="flex items-center gap-2.5 bg-white text-black hover:bg-zinc-200 transition-colors px-4 py-2.5 text-xs font-semibold tracking-widest uppercase focus:outline-none focus:ring-1 focus:ring-white"
            aria-label={`Shopping bag containing ${cartCount} items`}
          >
            <ShoppingBag className="w-4 h-4" />
            <span className="font-technical text-[11px]">BAG ({cartCount})</span>
          </button>
        </div>
      </div>

      {/* Mobile Sub-Navigation Bar */}
      <div className="md:hidden flex items-center justify-around py-2.5 border-t border-zinc-900 bg-zinc-950 text-[11px] font-technical uppercase tracking-wider text-zinc-400">
        <NavLink
          to="/collections"
          className={({ isActive }) => (isActive ? 'text-white font-bold' : '')}
        >
          Collections
        </NavLink>
        <NavLink
          to="/custom-apparel"
          className={({ isActive }) => (isActive ? 'text-white font-bold' : '')}
        >
<<<<<<< HEAD
          Custom
        </NavLink>
        <NavLink
          to="/lookbook"
          className={({ isActive }) => (isActive ? 'text-white font-bold' : '')}
        >
          Lookbook
        </NavLink>
        <NavLink
          to="/sizing"
          className={({ isActive }) => (isActive ? 'text-white font-bold' : '')}
=======
            Apparel

        </button>
        <button 
          onClick={() => navigateTo('sizing')}
          className={currentPage === 'sizing' ? 'text-white font-bold' : ''}
>>>>>>> 4f9773030ec2c7bf35cb1c302221099358e8ae34
        >
          Sizing
        </NavLink>
        <NavLink
          to={user ? '/account' : '/auth'}
          className={({ isActive }) => (isActive ? 'text-white font-bold' : '')}
        >
          {user ? 'Account' : 'Sign In'}
        </NavLink>
      </div>
    </header>
  );
};
