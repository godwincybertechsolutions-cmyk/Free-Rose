import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';

export const NotFoundPage: React.FC = () => {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-28 text-center space-y-6">
      <span className="font-technical text-xs uppercase tracking-[0.3em] text-zinc-500 block">
        Error 404 // Archive Not Found
      </span>
      <h1 className="font-editorial text-4xl sm:text-6xl text-white font-normal">
        This Garment Page Does Not Exist
      </h1>
      <p className="font-body text-sm text-zinc-400 font-light max-w-md mx-auto">
        The route you requested could not be found in the Free Rose catalogue. Explore our collections or craft a 1-of-1 piece in our Custom Apparel studio.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-4 pt-4">
        <Link
          to="/"
          className="px-6 py-3.5 bg-white text-black text-xs font-semibold uppercase tracking-[0.2em] hover:bg-zinc-200 transition-colors flex items-center gap-2"
        >
          <span>Return Home</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
        <Link
          to="/collections"
          className="px-6 py-3.5 border border-zinc-800 text-zinc-300 hover:border-white hover:text-white text-xs font-technical uppercase tracking-widest transition-colors"
        >
          Browse Collections
        </Link>
      </div>
    </div>
  );
};
