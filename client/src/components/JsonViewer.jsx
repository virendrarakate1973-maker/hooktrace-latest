// Renders syntax-highlighted JSON using React elements (no dangerouslySetInnerHTML).
const JSON_TOKEN_REGEX =
  /("(?:\\u[a-zA-Z0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(?:true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+-]?\d+)?)/g;

export default function JsonViewer({ text }) {
  if (!text) {
    return <pre className="code-block">(empty body)</pre>;
  }

  const parts = [];
  let lastIndex = 0;
  let match;
  JSON_TOKEN_REGEX.lastIndex = 0;

  while ((match = JSON_TOKEN_REGEX.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }

    const token = match[0];
    let cls = 'tok-number';
    if (token.startsWith('"')) {
      cls = match[2] ? 'tok-key' : 'tok-string';
    } else if (token === 'true' || token === 'false') {
      cls = 'tok-boolean';
    } else if (token === 'null') {
      cls = 'tok-null';
    }

    parts.push(
      <span key={match.index} className={cls}>
        {token}
      </span>
    );
    lastIndex = JSON_TOKEN_REGEX.lastIndex;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }

  return <pre className="code-block">{parts}</pre>;
}
