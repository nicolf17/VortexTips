import { useEffect } from 'react';

/** For a page over the list: what is behind stays where it was, and Escape goes back to it. */
export function useFullPage(onClose: () => void) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    const { overflow } = document.documentElement.style;
    document.documentElement.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.documentElement.style.overflow = overflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);
}
