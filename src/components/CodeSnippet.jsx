export default function CodeSnippet({ snippet, onClick }) {
  return (
    <article
      className="snippet-card"
      onClick={() => onClick(snippet)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => e.key === 'Enter' && onClick(snippet)}
    >
      <header className="snippet-card-header">
        <h3 className="snippet-title">{snippet.title}</h3>
        <span className="snippet-lang">{snippet.language}</span>
      </header>
      <pre className="snippet-preview">
        {snippet.code.split('\n').slice(0, 5).join('\n')}
        {snippet.code.split('\n').length > 5 ? '\n…' : ''}
      </pre>
    </article>
  );
}
