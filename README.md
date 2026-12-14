# Casetree

A VS Code extension that shows the C# tests in your solution, read directly from the source code.

Casetree is in early development. This version lists NUnit tests. It does not run them yet.

## Requirements

- VS Code 1.100 or later
- The .NET 10 SDK or later. Your test projects can target .NET 8 or later.

## Build and install

You need Node 24.

```sh
npm ci
npm run package
code --install-extension casetree-0.1.0.vsix
```

Then open a folder with NUnit tests and select the Casetree icon in the sidebar.

## Privacy

Casetree collects no usage data. It does not read, build or run anything in a workspace that you have not trusted.
