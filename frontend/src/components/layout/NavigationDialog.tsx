import { useLayoutEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';

interface NavigationDialogProps {
  title: string;
  onDismiss: () => void;
  children: ReactNode;
  anchor?: DOMRect;
  drawer?: boolean;
}

/** Native modal focus containment and Escape handling also cover nested drawer menus. */
export function NavigationDialog({ title, onDismiss, children, anchor, drawer }: NavigationDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    // React's autoFocus runs while a native dialog is still hidden.
    dialog.querySelector<HTMLElement>('[data-initial-focus]')?.focus();
    if (anchor) {
      const align = () => {
        const { width, height } = dialog.getBoundingClientRect();
        const x = anchor.right + width + 16 <= window.innerWidth
          ? anchor.right + 6
          : Math.max(8, Math.min(window.innerWidth - width - 8, anchor.left - width - 6));
        dialog.style.left = `${x}px`;
        dialog.style.top = `${Math.max(8, Math.min(anchor.top, window.innerHeight - height - 8))}px`;
      };
      const observer = new ResizeObserver(align);
      observer.observe(dialog);
      window.addEventListener('resize', align);
      align();
      return () => {
        window.removeEventListener('resize', align);
        observer.disconnect();
        dialog.close();
      };
    }
    return () => dialog.close();
  }, [anchor]);

  const position = drawer
    ? 'm-0 h-dvh max-h-dvh w-72 max-w-[95vw] backdrop:bg-black/45'
    : anchor
      ? 'm-0 w-56 rounded-xl backdrop:bg-transparent'
      : 'm-auto w-[400px] rounded-2xl backdrop:bg-black/45';

  return (
    <dialog
      ref={ref}
      aria-label={title}
      className={`${position} border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] text-[13px] overflow-y-auto overscroll-contain`}
      style={{ boxShadow: 'var(--shadow-popover)' }}
      onCancel={(event) => { event.preventDefault(); onDismiss(); }}
      onClick={(event) => { if (event.target === event.currentTarget) onDismiss(); }}
    >
      {children}
    </dialog>
  );
}

export function navigateMenu(event: KeyboardEvent<HTMLDivElement>) {
  const items = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:enabled'));
  const active = items.indexOf(document.activeElement as HTMLButtonElement);
  let next = active;
  switch (event.key) {
    case 'ArrowUp': next = active - 1; break;
    case 'ArrowDown': next = active + 1; break;
    case 'Home': next = 0; break;
    case 'End': next = items.length - 1; break;
    default: return;
  }
  event.preventDefault();
  items[(next + items.length) % items.length]?.focus();
}
