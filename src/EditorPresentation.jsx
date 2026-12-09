import { useLayoutEffect, useRef } from 'react';
import { X } from 'lucide-react';
import './editor-presentation.css';

function moveEditor(dialog, offset) {
  const available = dialog.parentElement.getBoundingClientRect().height - dialog.getBoundingClientRect().height;
  dialog.style.top = `${Math.max(0, Math.min(offset, available))}px`;
}

export default function EditorPresentation({ open, studentId, onClose, title, closeLabel, moveHint, lang = 'en', decisionColor, children }) {
  const dialogRef = useRef(null);
  const layerRef = useRef(null);
  const dragRef = useRef(null);

  useLayoutEffect(() => {
    dragRef.current = null;
    if (open) dialogRef.current.style.top = '0px';
  }, [open, studentId]);

  useLayoutEffect(() => {
    const layer = layerRef.current;
    const rail = layer.closest('.workspace-controls');
    const navigation = rail.closest('.simplified-shell').querySelector('.workspace-section-nav');
    const outcomes = rail.querySelector('.workspace-comparison');
    const dialog = dialogRef.current;
    const position = () => {
      const bounds = rail.getBoundingClientRect();
      const panel = outcomes.getBoundingClientRect();
      const viewportTop = window.visualViewport?.offsetTop ?? 0;
      const viewportBottom = Math.min(window.innerHeight, viewportTop + (window.visualViewport?.height ?? window.innerHeight));
      const top = Math.max(viewportTop, navigation.getBoundingClientRect().bottom, bounds.top + rail.clientTop, panel.top);
      const bottom = Math.min(viewportBottom - 8, bounds.bottom - rail.clientTop, panel.bottom);
      const height = bottom - top >= 64 ? bottom - top : 0;
      Object.assign(layer.style, {
        left: `${panel.left}px`, top: `${top}px`,
        width: `${panel.width}px`, height: `${height}px`,
        visibility: height > 0 ? 'visible' : 'hidden',
      });
      layer.inert = !open || height === 0;
      if (dialog.open && height > 0) moveEditor(dialog, parseFloat(dialog.style.top) || 0);
    };
    position();
    const observer = new ResizeObserver(position);
    observer.observe(rail);
    observer.observe(outcomes);
    observer.observe(rail.querySelector('.workspace-confusion'));
    observer.observe(dialog);
    window.addEventListener('resize', position);
    window.addEventListener('scroll', position, true);
    window.visualViewport?.addEventListener('resize', position);
    window.visualViewport?.addEventListener('scroll', position);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', position);
      window.removeEventListener('scroll', position, true);
      window.visualViewport?.removeEventListener('resize', position);
      window.visualViewport?.removeEventListener('scroll', position);
    };
  }, [open]);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!open) {
      if (!dialog.open) return;
      let finished = false;
      const finishClosing = () => {
        if (finished) return;
        finished = true;
        const focus = document.activeElement;
        const rail = dialog.closest('.workspace-controls');
        const railScrollTop = rail.scrollTop;
        const pageScroll = { left: window.scrollX, top: window.scrollY };
        dialog.close();
        if (focus?.isConnected && !dialog.contains(focus)) focus.focus?.({ preventScroll: true });
        rail.scrollTop = railScrollTop;
        window.scrollTo({ ...pageScroll, behavior: 'instant' });
      };
      const onExitEnd = event => {
        if (event.target === dialog && event.animationName === 'editor-slide-out') finishClosing();
      };
      dialog.addEventListener('animationend', onExitEnd);
      // Wait for the visual exit, with a fallback if the browser cancels it.
      const duration = parseFloat(getComputedStyle(dialog).animationDuration) * 1000;
      const timer = window.setTimeout(finishClosing, (duration || 300) + 100);
      return () => {
        window.clearTimeout(timer);
        dialog.removeEventListener('animationend', onExitEnd);
      };
    }
    if (dialog.open) return;
    const previousFocus = document.activeElement;
    const rail = dialog.closest('.workspace-controls');
    const railScrollTop = rail?.scrollTop;
    const pageScroll = { left: window.scrollX, top: window.scrollY };
    dialog.show();
    // Native dialog focus must not scroll the page when a sample is selected.
    if (previousFocus?.isConnected && typeof previousFocus.focus === 'function') {
      previousFocus.focus({ preventScroll: true });
    }
    if (rail) rail.scrollTop = railScrollTop;
    window.scrollTo({ ...pageScroll, behavior: 'instant' });
  }, [open]);

  useLayoutEffect(() => {
    if (!open) return undefined;
    const onKeyDown = event => {
      if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return;
      // Help popovers, income cancellation and active drags handle Escape first.
      if (document.querySelector(':popover-open')) return;
      if (document.querySelector('[data-policy-help]')) return;
      if (document.querySelector('[data-dragging="student"], [data-dragging="threshold"]')) return;
      event.preventDefault();
      onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  return <div ref={layerRef} className="editor-drawer-layer" data-open={open} inert={!open}>
    <dialog ref={dialogRef} id="counterfactual-editor"
    className="workspace-counterfactual simplified-panel has-explorer-editor editor-surface"
    aria-label={title} lang={lang} style={{ '--decision-color': decisionColor }}
    onCancel={event => {
      event.preventDefault();
      onClose();
    }}>
    <div className="editor-heading">
      <h2 id="counterfactual-editor-title" className="workspace-section-title font-bold leading-tight text-white"
        onPointerDown={event => {
          if (!event.isPrimary || event.button !== 0) return;
          dragRef.current = { id: event.pointerId, grabY: event.clientY - dialogRef.current.getBoundingClientRect().top };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={event => {
          const drag = dragRef.current;
          if (drag?.id !== event.pointerId) return;
          moveEditor(dialogRef.current, event.clientY - drag.grabY - layerRef.current.getBoundingClientRect().top);
        }}
        onLostPointerCapture={event => {
          if (dragRef.current?.id === event.pointerId) dragRef.current = null;
        }}>
        {title}
      </h2>
      <button type="button" className="editor-close" aria-label={closeLabel} onClick={onClose}
        aria-description={moveHint}
        onKeyDown={event => {
          if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
          event.preventDefault();
          const dialog = dialogRef.current;
          moveEditor(dialog, (parseFloat(dialog.style.top) || 0) + (event.key === 'ArrowUp' ? -16 : 16));
        }}>
        <X size={16} />
      </button>
    </div>
    {children}
    </dialog>
  </div>;
}
