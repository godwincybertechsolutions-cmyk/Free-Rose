import React, { createContext, useContext, useEffect, useMemo, useCallback } from 'react';
import { matchPath, useLocation, useNavigate } from 'react-router-dom';
import type { CollectionId } from '../types/brand';

export type PageRoute =
  | 'home'
  | 'collections'
  | 'collection-detail'
  | 'atelier'
<<<<<<< HEAD
  | 'lookbook'
  | 'sizing'
  | 'auth'
  | 'account';
=======
  | 'sizing';
>>>>>>> 4f9773030ec2c7bf35cb1c302221099358e8ae34

interface NavigationContextType {
  currentPage: PageRoute;
  selectedCollectionId: CollectionId | null;
  navigateTo: (page: PageRoute, collectionId?: CollectionId) => void;
}

const NavigationContext = createContext<NavigationContextType | undefined>(undefined);

const ROUTE_PATHS: Record<Exclude<PageRoute, 'collection-detail'>, string> = {
  home: '/',
  collections: '/collections',
  atelier: '/custom-apparel',
  lookbook: '/lookbook',
  sizing: '/sizing',
  auth: '/auth',
  account: '/account',
};

export const NavigationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const location = useLocation();
  const navigate = useNavigate();

  // Scroll to top whenever the path changes
  useEffect(() => {
<<<<<<< HEAD
=======
    const parseHash = () => {
      const hash = window.location.hash.replace('#', '').trim();
      if (!hash || hash === '/' || hash === 'home') {
        setCurrentPage('home');
        setSelectedCollectionId(null);
      } else if (hash.startsWith('collection/')) {
        const id = hash.split('/')[1] as CollectionId;
        setCurrentPage('collection-detail');
        setSelectedCollectionId(id);
      } else if (hash === 'collections') {
        setCurrentPage('collections');
        setSelectedCollectionId(null);
      } else if (hash === 'atelier') {
        setCurrentPage('atelier');
      } else if (hash === 'sizing') {
        setCurrentPage('sizing');
      } else {
        setCurrentPage('home');
      }
    };

    parseHash();
    window.addEventListener('hashchange', parseHash);
    return () => window.removeEventListener('hashchange', parseHash);
  }, []);

  const navigateTo = (page: PageRoute, collectionId?: CollectionId) => {
    setCurrentPage(page);
    if (page === 'collection-detail' && collectionId) {
      setSelectedCollectionId(collectionId);
      window.location.hash = `collection/${collectionId}`;
    } else if (page === 'home') {
      setSelectedCollectionId(null);
      window.location.hash = '';
    } else {
      setSelectedCollectionId(null);
      window.location.hash = page;
    }
>>>>>>> 4f9773030ec2c7bf35cb1c302221099358e8ae34
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [location.pathname]);

  const { currentPage, selectedCollectionId } = useMemo(() => {
    const path = location.pathname;
    const collectionMatch = matchPath('/collections/:collectionId', path);
    if (collectionMatch?.params.collectionId) {
      return {
        currentPage: 'collection-detail' as PageRoute,
        selectedCollectionId: collectionMatch.params.collectionId as CollectionId,
      };
    }

    if (path === '/collections') return { currentPage: 'collections' as PageRoute, selectedCollectionId: null };
    if (path === '/custom-apparel' || path === '/atelier') {
      return { currentPage: 'atelier' as PageRoute, selectedCollectionId: null };
    }
    if (path === '/lookbook') return { currentPage: 'lookbook' as PageRoute, selectedCollectionId: null };
    if (path === '/sizing') return { currentPage: 'sizing' as PageRoute, selectedCollectionId: null };
    if (path === '/auth' || path === '/login' || path === '/signup') {
      return { currentPage: 'auth' as PageRoute, selectedCollectionId: null };
    }
    if (path === '/account') return { currentPage: 'account' as PageRoute, selectedCollectionId: null };

    return { currentPage: 'home' as PageRoute, selectedCollectionId: null };
  }, [location.pathname]);

  const navigateTo = useCallback(
    (page: PageRoute, collectionId?: CollectionId) => {
      if (page === 'collection-detail' && collectionId) {
        navigate(`/collections/${collectionId}`);
        return;
      }
      if (page === 'collection-detail') {
        navigate('/collections');
        return;
      }
      navigate(ROUTE_PATHS[page]);
    },
    [navigate]
  );

  return (
    <NavigationContext.Provider value={{ currentPage, selectedCollectionId, navigateTo }}>
      {children}
    </NavigationContext.Provider>
  );
};

export const useNavigation = () => {
  const context = useContext(NavigationContext);
  if (!context) {
    throw new Error('useNavigation must be used within a NavigationProvider');
  }
  return context;
};
