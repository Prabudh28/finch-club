import { X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, type ReactNode } from 'react';

export function Sheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center"
          onClick={onClose}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90dvh] border border-white/10 bg-ink-900 shadow-2xl w-full max-w-xl overflow-y-auto rounded-t-3xl p-6 sm:rounded-3xl"
            initial={{ y: 40 }}
            animate={{ y: 0 }}
            exit={{ y: 40 }}
          >
            <div className="mb-4 flex items-start justify-between gap-4">
              <h2 className="text-xl font-semibold">{title}</h2>
              <button
                onClick={onClose}
                aria-label="Close"
                className="text-ink-300 hover:text-ink-100"
              >
                <X className="size-5" />
              </button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export const inputCls =
  'w-full rounded-xl border border-ink-700 bg-ink-900 px-4 py-3 text-base outline-none placeholder:text-ink-500 focus:border-gold-400';
export const primaryBtn =
  'w-full rounded-full bg-gold-500 px-5 py-3 font-medium text-ink-950 transition hover:bg-gold-400 disabled:opacity-50';
export const ghostBtn =
  'w-full rounded-full border border-ink-700 px-5 py-3 text-sm text-ink-300 transition hover:text-ink-100';
