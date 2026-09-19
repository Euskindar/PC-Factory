export default function CodeModal({ snippet, onClose, onCopy, copied }) {
  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-label={snippet.title}>
        <div className="modal-header">
          <h2 className="modal-title">{snippet.title}</h2>
          <span className="snippet-lang">{snippet.language}</span>
          <button className="modal-close" onClick={onClose} aria-label="Cerrar">×</button>
        </div>
        <pre className="modal-code">{snippet.code}</pre>
        <div className="modal-footer">
          <button
            className="copy-btn"
            onClick={() => onCopy(snippet.code)}
            disabled={copied}
          >
            {copied ? 'Copiado ✓' : 'Copiar código'}
          </button>
        </div>
      </div>
    </div>
  );
}
