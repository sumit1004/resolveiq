import { useEffect } from 'react';
import { X } from 'lucide-react';
import { Button } from '../common/Button.jsx';

export function Drawer({ isOpen, title, onClose, children, footer = null }) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="drawer-panel">
        <div className="modal-header">
          <h2 id="drawer-title" style={{ margin: 0 }}>
            {title}
          </h2>
          <Button variant="icon" onClick={onClose} aria-label="Close drawer">
            <X size={16} />
          </Button>
        </div>
        <div className="modal-body" style={{ flex: 1 }}>
          {children}
        </div>
        {footer && <div className="modal-footer">{footer}</div>}
      </div>
    </div>
  );
}
