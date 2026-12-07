import { type ReactNode, useEffect } from 'react';
import './entryDialog.css';

type EntryDialogProps = {
  open: boolean;
  title: string;
  description: string;
  icon: ReactNode;
  closeLabel: string;
  isSubmitting?: boolean;
  backdropClassName: string;
  dialogClassName: string;
  headerClassName?: string;
  iconClassName: string;
  titleClassName?: string;
  descriptionClassName?: string;
  children: ReactNode;
  onClose: () => void;
};

export const EntryDialog = ({
  open,
  title,
  description,
  icon,
  closeLabel,
  isSubmitting = false,
  backdropClassName,
  dialogClassName,
  headerClassName,
  iconClassName,
  titleClassName,
  descriptionClassName,
  children,
  onClose,
}: EntryDialogProps) => {
  useEffect(() => {
    if (!open) {
      return;
    }

    const originalOverflow = document.body.style.overflow;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = originalOverflow;
    };
  }, [open, isSubmitting, onClose]);

  if (!open) {
    return null;
  }

  const handleBackdropMouseDown = () => {
    if (!isSubmitting) {
      onClose();
    }
  };

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: cba
    <div
      className={`entry-dialog-backdrop ${backdropClassName}`}
      role='presentation'
      onMouseDown={handleBackdropMouseDown}
    >
      <section
        className={`entry-dialog ${dialogClassName}`}
        role='dialog'
        aria-modal='true'
        aria-labelledby={`${dialogClassName}-title`}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <button
          type='button'
          className='entry-dialog__close'
          aria-label={closeLabel}
          onClick={onClose}
          disabled={isSubmitting}
        >
          ×
        </button>

        <header className={`entry-dialog__header ${headerClassName ?? ''}`}>
          <div className={`entry-dialog__icon ${iconClassName}`} aria-hidden='true'>
            {icon}
          </div>
          <h2
            id={`${dialogClassName}-title`}
            className={`entry-dialog__title ${titleClassName ?? ''}`}
          >
            {title}
          </h2>
          <p className={`entry-dialog__description ${descriptionClassName ?? ''}`}>{description}</p>
        </header>

        {children}
      </section>
    </div>
  );
};
