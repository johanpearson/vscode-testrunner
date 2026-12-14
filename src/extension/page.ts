interface PageOptions {
  cspSource: string;
  nonce: string;
  script: string;
  style: string;
}

export function pageHtml({ cspSource, nonce, script, style }: PageOptions): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${cspSource}; script-src 'nonce-${nonce}'">
<link rel="stylesheet" href="${style}">
<title>Casetree</title>
</head>
<body><script nonce="${nonce}" src="${script}"></script></body>
</html>`;
}
