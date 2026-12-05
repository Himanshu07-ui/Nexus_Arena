export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  onConfirm,
  onCancel,
  busy = false,
}) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#252923]/65 p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="editorial-panel max-w-md w-full p-6 space-y-4">
        <h3 className="font-display text-lg font-semibold text-[#252923]">{title}</h3>
        <p className="text-sm text-[#77776D] leading-relaxed">{message}</p>
        <div className="flex justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="btn-ghost px-4 py-2 text-sm"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className={`px-4 py-2 text-sm rounded-[3px] font-semibold transition-colors ${
              destructive
                ? 'bg-[#A65E3C] text-[#F6F2E9] hover:bg-[#8E4E30]'
                : 'bg-[#252923] text-[#F6F2E9] hover:bg-[#3A4037]'
            }`}
          >
            {busy ? 'Processing...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
