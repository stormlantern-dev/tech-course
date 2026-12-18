// gopls for the editor: completion (with automatic imports), hover,
// signature help and diagnostics, from a gopls running in the guest.
//
//   Monaco ── JSON-RPC (LSP) over pipes ──▶ gopls serve (in the guest)
//
// On wali (the Go track since it left unkernel) `vm.spawn` is main.js's:
// the guest's init started gopls at boot on a second console, /dev/hvc1,
// and these are that console's streams (wali.js); the path, cwd and env
// below are unkernel's, and init sets its own (~/course, HOME=/root).
//
// gopls runs as the course user with ~/course as its workspace; every
// lesson directory is a module of its own, and gopls makes a view per
// go.mod of the files that are open. The editor's text goes to gopls with
// every change (full text: the files are small), so a completion sees what
// is typed, not what was last saved.
//
// The first answer after the start takes a while: gopls type-checks the
// packages the code imports (fmt and what it needs) under the JIT. The
// image warms gopls's cache with the lessons' imports (scripts/
// warm-go-cache.mjs), so that is mostly a load from ~/.cache/gopls.
//
// The editor works without it: an image without gopls, a failed start or
// gopls exiting only switch these features off. ?lsp=0 leaves it off.

const enc = new TextEncoder();
const dec = new TextDecoder();
const GOPLS = "/usr/local/bin/gopls";

// LSP CompletionItemKind (1-based) → Monaco's names.
const KINDS = [null, "Text", "Method", "Function", "Constructor", "Field", "Variable", "Class", "Interface", "Module", "Property", "Unit", "Value", "Enum", "Keyword", "Snippet", "Color", "File", "Reference", "Folder", "EnumMember", "Constant", "Struct", "Event", "Operator", "TypeParameter"];

export async function startGopls({ vm, monaco, root, mark }) {
  const t0 = performance.now();
  let proc;
  try {
    proc = await vm.spawn(GOPLS, ["serve"], {
      pty: false,
      cwd: root,
      env: { HOME: "/home/user", PATH: "/usr/local/go/bin:/usr/local/bin:/usr/bin:/bin", GOTELEMETRY: "off", LANG: "C.UTF-8" },
    });
  } catch (err) {
    console.info("gopls: not started", err);
    return null;
  }
  const writer = proc.stdin.getWriter();
  let alive = true;
  const pending = new Map();
  let nextId = 0;

  const send = (msg) => {
    if (!alive) return;
    const body = enc.encode(JSON.stringify({ jsonrpc: "2.0", ...msg }));
    const head = enc.encode(`Content-Length: ${body.length}\r\n\r\n`);
    const out = new Uint8Array(head.length + body.length);
    out.set(head);
    out.set(body, head.length);
    writer.write(out).catch(() => {});
  };
  const notify = (method, params) => send({ method, params });
  const request = (method, params, token) => new Promise((resolve, reject) => {
    if (!alive) return reject(new Error("gopls is not running"));
    const id = ++nextId;
    pending.set(id, { resolve, reject });
    send({ id, method, params });
    token?.onCancellationRequested?.(() => notify("$/cancelRequest", { id }));
  });

  // ---- reading: Content-Length framed messages ----
  const onMessage = (msg) => {
    if (msg.id != null && !msg.method) {
      const p = pending.get(msg.id);
      if (!p) return;
      pending.delete(msg.id);
      if (msg.error) p.reject(Object.assign(new Error(msg.error.message), { code: msg.error.code }));
      else p.resolve(msg.result);
      return;
    }
    if (msg.method === "textDocument/publishDiagnostics") return showDiagnostics(msg.params);
    // Requests from gopls (configuration, progress tokens, ...): an empty answer.
    if (msg.id != null) send({ id: msg.id, result: msg.method === "workspace/configuration" ? (msg.params?.items ?? []).map(() => null) : null });
  };
  (async () => {
    const reader = proc.stdout.getReader();
    let buf = new Uint8Array(0);
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      const joined = new Uint8Array(buf.length + value.length);
      joined.set(buf);
      joined.set(value, buf.length);
      buf = joined;
      for (;;) {
        // The header is ASCII; find its end (\r\n\r\n).
        let end = -1;
        for (let i = 0; i + 3 < buf.length; i++) {
          if (buf[i] === 13 && buf[i + 1] === 10 && buf[i + 2] === 13 && buf[i + 3] === 10) { end = i; break; }
        }
        if (end < 0) break;
        const m = /Content-Length:\s*(\d+)/i.exec(dec.decode(buf.subarray(0, end)));
        const len = m ? Number(m[1]) : 0;
        if (buf.length < end + 4 + len) break;
        const body = dec.decode(buf.subarray(end + 4, end + 4 + len));
        buf = buf.slice(end + 4 + len);
        try { onMessage(JSON.parse(body)); } catch (err) { console.warn("gopls: bad message", err); }
      }
    }
  })().catch(() => {}).finally(() => {
    alive = false;
    for (const p of pending.values()) p.reject(new Error("gopls exited"));
    pending.clear();
    for (const m of monaco.editor.getModels()) monaco.editor.setModelMarkers(m, "gopls", []);
    console.info("gopls: exited");
  });
  // stderr: gopls logs there; keep it out of the way, but drain it.
  proc.stderr?.pipeTo(new WritableStream({ write: (b) => { if (location.search.includes("lsp=debug")) console.debug("gopls:", dec.decode(b)); } })).catch(() => {});

  // ---- start ----
  const rootUri = `file://${root}`;
  try {
    await request("initialize", {
      processId: null,
      rootUri,
      workspaceFolders: [{ uri: rootUri, name: "course" }],
      capabilities: {
        textDocument: {
          synchronization: { didSave: false },
          completion: { completionItem: { snippetSupport: true, documentationFormat: ["markdown", "plaintext"] }, contextSupport: true },
          hover: { contentFormat: ["markdown", "plaintext"] },
          signatureHelp: { signatureInformation: { documentationFormat: ["markdown", "plaintext"], parameterInformation: { labelOffsetSupport: true } } },
          publishDiagnostics: { relatedInformation: false },
        },
        workspace: { workspaceFolders: true, configuration: true },
      },
      initializationOptions: { usePlaceholders: true, completeUnimported: true, staticcheck: false, linksInHover: false },
    });
  } catch (err) {
    console.info("gopls: initialize failed", err);
    proc.kill();
    return null;
  }
  notify("initialized", {});

  // ---- documents ----
  const isGo = (m) => m.uri.scheme === "file" && m.uri.path.endsWith(".go") && m.uri.path.startsWith(root + "/");
  const versions = new Map(); // uri → version
  const track = (m) => {
    if (!isGo(m) || versions.has(m.uri.toString())) return;
    const uri = m.uri.toString();
    versions.set(uri, 1);
    notify("textDocument/didOpen", { textDocument: { uri, languageId: "go", version: 1, text: m.getValue() } });
    const sub = m.onDidChangeContent(() => {
      const v = versions.get(uri) + 1;
      versions.set(uri, v);
      notify("textDocument/didChange", { textDocument: { uri, version: v }, contentChanges: [{ text: m.getValue() }] });
    });
    m.onWillDispose(() => {
      sub.dispose();
      versions.delete(uri);
      notify("textDocument/didClose", { textDocument: { uri } });
    });
  };
  monaco.editor.getModels().forEach(track);
  monaco.editor.onDidCreateModel(track);

  const pos = (p) => ({ line: p.lineNumber - 1, character: p.column - 1 });
  const range = (r) => new monaco.Range(r.start.line + 1, r.start.character + 1, r.end.line + 1, r.end.character + 1);
  const doc = (m) => ({ uri: m.uri.toString() });
  const markdown = (d) => (d == null ? undefined : typeof d === "string" ? { value: d } : { value: d.value, isTrusted: false });

  function showDiagnostics({ uri, diagnostics }) {
    const m = monaco.editor.getModel(monaco.Uri.parse(uri));
    if (!m) return;
    const sev = { 1: monaco.MarkerSeverity.Error, 2: monaco.MarkerSeverity.Warning, 3: monaco.MarkerSeverity.Info, 4: monaco.MarkerSeverity.Hint };
    monaco.editor.setModelMarkers(m, "gopls", diagnostics.map((d) => ({
      severity: sev[d.severity] ?? monaco.MarkerSeverity.Error,
      message: d.message,
      source: d.source,
      startLineNumber: d.range.start.line + 1,
      startColumn: d.range.start.character + 1,
      endLineNumber: d.range.end.line + 1,
      endColumn: Math.max(d.range.end.character + 1, d.range.start.character + 2),
    })));
  }

  // ---- features ----
  const subs = [];
  subs.push(monaco.languages.registerCompletionItemProvider("go", {
    triggerCharacters: ["."],
    async provideCompletionItems(m, p, ctx, token) {
      if (!isGo(m) || !alive) return { suggestions: [] };
      const res = await request("textDocument/completion", {
        textDocument: doc(m), position: pos(p),
        context: ctx.triggerCharacter ? { triggerKind: 2, triggerCharacter: ctx.triggerCharacter } : { triggerKind: 1 },
      }, token).catch(() => null);
      const items = Array.isArray(res) ? res : res?.items ?? [];
      const word = m.getWordUntilPosition(p);
      const fallback = new monaco.Range(p.lineNumber, word.startColumn, p.lineNumber, word.endColumn);
      return {
        incomplete: !!res?.isIncomplete,
        suggestions: items.map((it, i) => {
          const edit = it.textEdit;
          const r = edit ? (edit.range ? range(edit.range) : { insert: range(edit.insert), replace: range(edit.replace) }) : fallback;
          return {
            label: it.label,
            kind: monaco.languages.CompletionItemKind[KINDS[it.kind] ?? "Text"],
            detail: it.detail,
            documentation: markdown(it.documentation),
            insertText: edit?.newText ?? it.insertText ?? it.label,
            insertTextRules: it.insertTextFormat === 2 ? monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet : undefined,
            range: r,
            filterText: it.filterText,
            sortText: it.sortText ?? String(i).padStart(5, "0"),
            preselect: it.preselect,
            // Automatic imports: completing strings.Fields adds import "strings".
            additionalTextEdits: it.additionalTextEdits?.map((e) => ({ range: range(e.range), text: e.newText })),
          };
        }),
      };
    },
  }));
  subs.push(monaco.languages.registerHoverProvider("go", {
    async provideHover(m, p, token) {
      if (!isGo(m) || !alive) return null;
      const res = await request("textDocument/hover", { textDocument: doc(m), position: pos(p) }, token).catch(() => null);
      if (!res?.contents) return null;
      const c = res.contents;
      const contents = Array.isArray(c) ? c.map(markdown) : [markdown(c.kind ? c : c.value ? "```go\n" + c.value + "\n```" : c)];
      return { contents, range: res.range ? range(res.range) : undefined };
    },
  }));
  subs.push(monaco.languages.registerSignatureHelpProvider("go", {
    signatureHelpTriggerCharacters: ["(", ","],
    async provideSignatureHelp(m, p, token) {
      if (!isGo(m) || !alive) return null;
      const res = await request("textDocument/signatureHelp", { textDocument: doc(m), position: pos(p) }, token).catch(() => null);
      if (!res?.signatures?.length) return null;
      return {
        value: {
          signatures: res.signatures.map((s) => ({
            label: s.label,
            documentation: markdown(s.documentation),
            parameters: (s.parameters ?? []).map((q) => ({ label: q.label, documentation: markdown(q.documentation) })),
          })),
          activeSignature: res.activeSignature ?? 0,
          activeParameter: res.activeParameter ?? res.signatures[res.activeSignature ?? 0]?.activeParameter ?? 0,
        },
        dispose() {},
      };
    },
  }));
  subs.push(monaco.languages.registerDefinitionProvider("go", {
    // Go to definition within the open files (F12, Ctrl+click).
    async provideDefinition(m, p, token) {
      if (!isGo(m) || !alive) return null;
      const res = await request("textDocument/definition", { textDocument: doc(m), position: pos(p) }, token).catch(() => null);
      const list = (Array.isArray(res) ? res : res ? [res] : []).filter((l) => monaco.editor.getModel(monaco.Uri.parse(l.uri)));
      return list.map((l) => ({ uri: monaco.Uri.parse(l.uri), range: range(l.range) }));
    },
  }));

  const ms = Math.round(performance.now() - t0);
  mark?.("goplsReady");
  return {
    get alive() { return alive; },
    ms,
    request, // for tests and the console: window.__lsp.request(method, params)
    dispose() {
      subs.forEach((s) => s.dispose());
      if (alive) {
        request("shutdown").catch(() => {}).finally(() => notify("exit"));
      }
    },
  };
}
