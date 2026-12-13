import { useEffect, useState } from 'react';

/** Whether the window is at least `px` wide, following resizes. */
export function useMinWidth(px: number): boolean {
  const read = () => (typeof window === 'undefined' ? true : window.innerWidth >= px);
  const [wide, setWide] = useState(read);
  useEffect(() => {
    const onResize = () => setWide(window.innerWidth >= px);
    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [px]);
  return wide;
}
