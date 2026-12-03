import { useState, useRef, useCallback, useEffect } from 'react';

export function useToast() {
  const [toastState, setToastState] = useState(null);
  const timerRef = useRef(null);

  const showToast = useCallback((msg, kind = '') => {
    setToastState({ msg, kind });
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setToastState(null), 3200);
  }, []);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const copyText = useCallback(
    async (text, label = 'Link copied') => {
      try {
        await navigator.clipboard.writeText(text);
        showToast(label);
      } catch {
        window.prompt('Copy this:', text);
      }
    },
    [showToast]
  );

  return { toastState, showToast, copyText };
}
