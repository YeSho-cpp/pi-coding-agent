/** @vitest-environment jsdom */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { beforeAll, describe, expect, it } from "vitest";

import { parseFileReference } from "../../src/webview/features/conversation/markdown/fileReferences.js";
import {
  ensureKatex,
  renderMarkdownHtml,
  sanitizeMermaidSvg,
  sanitizePreviewHtml,
} from "../../src/webview/features/conversation/markdown/renderMarkdown.js";

describe("renderMarkdownHtml", () => {
  beforeAll(async () => {
    await ensureKatex();
  });

  it("renders dollar and slash math delimiters", () => {
    const inline = renderMarkdownHtml("area $a^2$ and \\(b^2\\)");
    expect(inline).toContain("katex");
    expect(inline).not.toContain("$a^2$");

    const block = renderMarkdownHtml("$$\\frac{1}{2}$$\n\n\\[x+y\\]");
    expect(block).toContain("math-block");
    expect(block).toContain("katex");
  });

  it("preserves KaTeX SVG glyphs for sqrt and other stretchy notations while blocking raw SVG", () => {
    const inlineRoot = document.createElement("div");
    inlineRoot.innerHTML = renderMarkdownHtml("$\\sqrt{a}$ and $\\widehat{abc}$ and $\\cancel{x}$");
    const svgs = [...inlineRoot.querySelectorAll(".katex svg")];
    expect(svgs.length).toBeGreaterThanOrEqual(3);
    expect(svgs[0]?.getAttribute("viewBox")).toBeTruthy();
    expect(svgs[0]?.getAttribute("preserveAspectRatio")).toBeTruthy();
    expect(inlineRoot.querySelector(".katex svg path[d]")).not.toBeNull();
    expect(inlineRoot.querySelector(".katex svg line")).not.toBeNull();

    const blockRoot = document.createElement("div");
    blockRoot.innerHTML = renderMarkdownHtml("$$\\sigma_y(\\tau) = \\frac{\\Delta\\Phi}{2\\pi\\nu_0 T_R} \\sqrt{\\frac{T}{\\tau}}$$");
    expect(blockRoot.querySelector(".katex svg path[d]")).not.toBeNull();

    const rawSvg = renderMarkdownHtml('<svg onload="alert(1)"><use href="https://evil.example/x.svg#a"/></svg>');
    const rawRoot = document.createElement("div");
    rawRoot.innerHTML = rawSvg;
    expect(rawRoot.querySelector("svg")).toBeNull();
    expect(rawRoot.querySelector("[onload]")).toBeNull();
  });

  it("still highlights fenced code and ignores raw html", () => {
    const html = renderMarkdownHtml("```js\nconst x = 1\n```\n\n<script>alert(1)</script>");
    expect(html).toContain("hljs");
    expect(html).not.toContain("<script>");
  });

  it("highlights diff lines and the changed substring of similar replacements", () => {
    const html = renderMarkdownHtml([
      "```diff",
      "@@ -1 +1 @@",
      "-const total = oldValue;",
      "+const total = newValue;",
      "```",
    ].join("\n"));
    const root = document.createElement("div");
    root.innerHTML = html;

    expect(root.querySelector("pre")?.classList.contains("language-diff")).toBe(true);
    expect(root.querySelectorAll(".hljs-diff-line")).toHaveLength(3);
    expect(root.querySelector(".hljs-deletion")?.textContent).toBe("-const total = oldValue;");
    expect(root.querySelector(".hljs-addition")?.textContent).toBe("+const total = newValue;");
    expect(root.querySelector(".hljs-deletion .hljs-diff-marker")?.textContent).toBe("-");
    expect(root.querySelector(".hljs-addition .hljs-diff-marker")?.textContent).toBe("+");
    expect(root.querySelector(".hljs-deletion .hljs-diff-emphasis")?.textContent).toBe("old");
    expect(root.querySelector(".hljs-addition .hljs-diff-emphasis")?.textContent).toBe("new");
    expect(root.querySelector("code")?.textContent).toBe(
      "@@ -1 +1 @@\n-const total = oldValue;\n+const total = newValue;\n",
    );
  });

  it("keeps unrelated replacement lines at whole-line diff highlighting", () => {
    const html = renderMarkdownHtml("```diff\n-alpha\n+omega\n```");
    const root = document.createElement("div");
    root.innerHTML = html;

    expect(root.querySelectorAll(".hljs-deletion, .hljs-addition")).toHaveLength(2);
    expect(root.querySelector(".hljs-diff-emphasis")).toBeNull();
  });

  it("keeps code text intact inside the scroll wrapper", () => {
    const html = renderMarkdownHtml("```js\nconst x = 1\n```");
    const root = document.createElement("div");
    root.innerHTML = html;

    expect(root.querySelector("pre > .code-scroll > code")?.textContent).toBe("const x = 1\n");
  });

  it("labels a tagged fence in a header band above the code", () => {
    const html = renderMarkdownHtml("```rust\nfn main() {}\n```");
    const root = document.createElement("div");
    root.innerHTML = html;

    expect(root.querySelector("pre > .code-head > .code-lang")?.textContent).toBe("rust");
    // The header must stay outside the scrolling area, otherwise it scrolls away.
    expect(root.querySelector(".code-scroll .code-head")).toBeNull();
  });

  it("labels untagged and indented blocks as text so Copy still lands top-right", () => {
    expect(renderMarkdownHtml("```\nplain\n```")).toContain('<span class="code-lang">text</span>');
    expect(renderMarkdownHtml("    indented code")).toContain('<span class="code-lang">text</span>');
  });

  it("gives indented code blocks the same fence chrome", () => {
    const html = renderMarkdownHtml("    indented code");
    expect(html).toContain(
      '<pre class="hljs"><span class="code-head"><span class="code-lang">text</span></span>' +
        '<span class="code-scroll"><code>indented code',
    );
  });

  it("gives every code block exactly one header so actions have a home", () => {
    const html = renderMarkdownHtml(
      ["```ts", "const a = 1;", "```", "", "```", "plain", "```", "", "    indented", ""].join("\n"),
    );
    const root = document.createElement("div");
    root.innerHTML = html;

    const blocks = [...root.querySelectorAll("pre.hljs")];
    expect(blocks).toHaveLength(3);
    for (const pre of blocks) {
      expect(pre.querySelectorAll(":scope > .code-head")).toHaveLength(1);
      expect(pre.querySelector(":scope > .code-head > .code-lang")?.textContent).toBeTruthy();
    }
    expect(blocks.map((pre) => pre.querySelector(".code-lang")?.textContent)).toEqual([
      "ts",
      "text",
      "text",
    ]);
  });

  it("wraps prose fences and scrolls fences whose columns carry meaning", () => {
    const prose = renderMarkdownHtml("```markdown\nlong prose line\n```");
    expect(prose).toContain('<pre class="hljs wrap">');

    // Column-aligned diagrams lose their meaning when a long line is folded.
    for (const language of ["text", "txt", "plaintext"]) {
      const diagram = renderMarkdownHtml("```" + language + "\nvmm = a * b  ->  c\n```");
      expect(diagram, language).toContain('<pre class="hljs">');
      expect(diagram, language).not.toContain("hljs wrap");
    }

    const code = renderMarkdownHtml("```ts\nconst x = 1;\n```");
    expect(code).toContain('<pre class="hljs">');
    expect(code).not.toContain("hljs wrap");
  });

  it("matches wrap languages case-insensitively but scrolls untagged fences", () => {
    for (const language of ["TeX", "LATEX", "MD", "Markdown"]) {
      expect(renderMarkdownHtml("```" + language + "\nx\n```"), language).toContain('<pre class="hljs wrap">');
    }
    expect(renderMarkdownHtml("```\nplain text\n```")).not.toContain("hljs wrap");
  });

  it("makes a wrapping fence wrap its code, not only the scroller", () => {
    // `pre code` sets white-space: pre, which beats the scroller's pre-wrap; without a rule on the
    // code element the line is clipped by overflow-x: hidden and cannot be scrolled to.
    const css = readFileSync(resolve("src/webview/styles/markdown.css"), "utf8");
    const codeRule = /\.markdown-body pre\.wrap code\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(codeRule).toContain("white-space: pre-wrap");
    expect(codeRule).toContain("overflow-wrap: anywhere");
    expect(css).toMatch(/\.markdown-body pre\.wrap \.code-scroll\s*\{[^}]*overflow-x:\s*hidden/);
  });

  it("keeps table headers and inline code cells intact with horizontal scrolling", () => {
    const css = readFileSync(resolve("src/webview/styles/markdown.css"), "utf8");
    expect(css).toMatch(/\.frost-table-scroll\s*\{[^}]*overflow-x:\s*auto/);
    expect(css).toMatch(/\.markdown-body \.frost-table-wrap th\s*\{[^}]*white-space:\s*nowrap/);
    expect(css).toMatch(/\.markdown-body \.frost-table-wrap td code:not\(pre code\)\s*\{[^}]*white-space:\s*nowrap/);
  });

  it("does not treat currency-like dollars as math", () => {
    const html = renderMarkdownHtml("price $20.00 today");
    expect(html).toContain("$20.00");
    expect(html).not.toContain("katex");
  });

  it("marks Markdown file links with their source location", () => {
    const html = renderMarkdownHtml("[source](src/file.ts:42:5)");
    const root = document.createElement("div");
    root.innerHTML = html;
    const link = root.querySelector("a");

    expect(link?.getAttribute("href")).toBe("#");
    expect(link?.getAttribute("data-file-path")).toBe("src/file.ts");
    expect(link?.getAttribute("data-file-line")).toBe("42");
    expect(link?.getAttribute("data-file-column")).toBe("5");
  });

  it("leaves plain file references as text", () => {
    const html = renderMarkdownHtml("See AGENTS.md and src/file.ts:42.");
    const root = document.createElement("div");
    root.innerHTML = html;

    expect(root.textContent?.trim()).toBe("See AGENTS.md and src/file.ts:42.");
    expect(root.querySelector("a")).toBeNull();
  });

  it("marks colon and GitHub-style line ranges", () => {
    const html = renderMarkdownHtml("`src/file.ts:5-10` [source](src/file.ts#L12-L14)");
    const root = document.createElement("div");
    root.innerHTML = html;
    const links = root.querySelectorAll("a.file-link");

    expect(links[0]?.getAttribute("data-file-line")).toBe("5");
    expect(links[0]?.getAttribute("data-file-end-line")).toBe("10");
    expect(links[1]?.getAttribute("data-file-line")).toBe("12");
    expect(links[1]?.getAttribute("data-file-end-line")).toBe("14");
  });

  it("makes an exact inline-code file reference clickable without changing other code", () => {
    const html = renderMarkdownHtml("`src/file.ts:42` and `const value = 42`");
    const root = document.createElement("div");
    root.innerHTML = html;

    expect(root.querySelector("a.file-link")?.textContent).toBe("file.ts:42");
    expect(root.querySelector("a.file-link")?.getAttribute("title")).toBe("src/file.ts:42");
    expect(root.querySelector("a.file-link")?.getAttribute("data-file-line")).toBe("42");
    expect([...root.querySelectorAll("code")].map((code) => code.textContent)).toEqual([
      "file.ts:42",
      "const value = 42",
    ]);
    expect(root.querySelectorAll("a.file-link")).toHaveLength(1);
  });

  it("shows only the file name in path chips and keeps the full path in the tooltip", () => {
    const html = renderMarkdownHtml("`/Users/yesho/Code/HPN/nccl-log-collector/sync.go`");
    const root = document.createElement("div");
    root.innerHTML = html;
    const link = root.querySelector("a.file-link");

    expect(link?.textContent).toBe("sync.go");
    expect(link?.getAttribute("title")).toBe("/Users/yesho/Code/HPN/nccl-log-collector/sync.go");
    expect(link?.getAttribute("data-file-path")).toBe("/Users/yesho/Code/HPN/nccl-log-collector/sync.go");
  });

  it("chips extensionless absolute and trailing-slash directory references by name", () => {
    const root = document.createElement("div");
    root.innerHTML = renderMarkdownHtml("`/Users/yesho/Code/HPN/mccl/pat-trace` and `/Users/yesho/Code/HPN/mccl/pat-trace/`");
    const links = [...root.querySelectorAll("a.file-link")];

    expect(links.map((link) => link.textContent)).toEqual(["pat-trace", "pat-trace"]);
    expect(links[0]?.getAttribute("data-file-path")).toBe("/Users/yesho/Code/HPN/mccl/pat-trace");
    expect(links[1]?.getAttribute("data-file-path")).toBe("/Users/yesho/Code/HPN/mccl/pat-trace/");
  });

  it("renders Markdown images as inert sanitized placeholders", () => {
    const html = renderMarkdownHtml('![diagram](./tmp/build.png "Build result")');
    const root = document.createElement("div");
    root.innerHTML = html;
    const image = root.querySelector("[data-markdown-image]");

    expect(image?.getAttribute("data-image-source")).toBe("./tmp/build.png");
    expect(image?.getAttribute("data-image-alt")).toBe("diagram");
    expect(image?.getAttribute("data-image-title")).toBe("Build result");
    expect(root.querySelector("img")).toBeNull();

    const formattedAlt = document.createElement("div");
    formattedAlt.innerHTML = renderMarkdownHtml("![a *formatted* label](./build.png)");
    expect(formattedAlt.querySelector("[data-image-alt]")?.getAttribute("data-image-alt")).toBe("a formatted label");

    const fileUri = document.createElement("div");
    fileUri.innerHTML = renderMarkdownHtml("![local](file:///C:/tmp/build.png)");
    expect(fileUri.querySelector("[data-image-source]")?.getAttribute("data-image-source"))
      .toBe("file:///C:/tmp/build.png");
  });

  it("preserves a link around an inert Markdown image", () => {
    const html = renderMarkdownHtml("[![diagram](./build.png)](https://example.com/details)");
    const root = document.createElement("div");
    root.innerHTML = html;

    expect(root.querySelector("a")?.getAttribute("href")).toBe("https://example.com/details");
    expect(root.querySelector("a > [data-markdown-image]")).not.toBeNull();
  });

  it("keeps HTTP links external rather than classifying them as files", () => {
    const html = renderMarkdownHtml("[docs](https://example.com/file.ts:42)");
    const root = document.createElement("div");
    root.innerHTML = html;
    const link = root.querySelector("a");

    expect(link?.getAttribute("href")).toBe("https://example.com/file.ts:42");
    expect(link?.hasAttribute("data-file-path")).toBe(false);
  });

  it("does not turn inline code with an unknown extension into a file link", () => {
    const html = renderMarkdownHtml("`data.bin:42` and `archive.zip`");
    const root = document.createElement("div");
    root.innerHTML = html;

    expect(root.querySelector("a.file-link")).toBeNull();
    expect(root.querySelectorAll("code")).toHaveLength(2);
  });

  it("chips a Dockerfile named by suffix, showing only its final segment", () => {
    const path = "/Users/me/miks/docker/gburn-amd.Dockerfile";
    const root = document.createElement("div");
    root.innerHTML = renderMarkdownHtml(`\`${path}\``);
    const link = root.querySelector("a.file-link");

    expect(link?.getAttribute("data-file-path")).toBe(path);
    expect(link?.querySelector("code")?.textContent).toBe("gburn-amd.Dockerfile");
    expect(link?.getAttribute("title")).toBe(path);
  });

  it("turns inline code with known text-file extensions and common base names into file links", () => {
    const html = renderMarkdownHtml("`Makefile:10` `LICENSE` `main.tex:15` `config.yaml` `src/utils.py`");
    const root = document.createElement("div");
    root.innerHTML = html;
    const links = root.querySelectorAll("a.file-link");

    expect(links).toHaveLength(5);
    expect(links[0]?.getAttribute("data-file-line")).toBe("10");
    expect(links[1]?.getAttribute("data-file-path")).toBe("LICENSE");
    expect(links[2]?.getAttribute("data-file-line")).toBe("15");
    expect(links[3]?.getAttribute("data-file-path")).toBe("config.yaml");
    expect(links[4]?.getAttribute("data-file-path")).toBe("src/utils.py");
  });

  it("still treats Markdown links as links regardless of extension", () => {
    const html = renderMarkdownHtml("[data](data.bin) [src](src/file.unknown)");
    const root = document.createElement("div");
    root.innerHTML = html;
    const links = root.querySelectorAll("a");

    expect(links).toHaveLength(2);
    expect(links[0]?.getAttribute("data-file-path")).toBe("data.bin");
    expect(links[1]?.getAttribute("data-file-path")).toBe("src/file.unknown");
  });
});

describe("parseFileReference", () => {
  it.each([
    ["src/file.ts", { path: "src/file.ts" }],
    ["src/file.ts:42", { path: "src/file.ts", line: 42 }],
    ["src/file.ts:42:5", { path: "src/file.ts", line: 42, column: 5 }],
    ["src/file.ts:5-10", { path: "src/file.ts", line: 5, endLine: 10 }],
    ["src/file.ts#L12", { path: "src/file.ts", line: 12 }],
    ["src/file.ts#L12-L14", { path: "src/file.ts", line: 12, endLine: 14 }],
    ["/home/user/.bashrc", { path: "/home/user/.bashrc" }],
    ["C:\\work\\file.ts:7:2", { path: "C:\\work\\file.ts", line: 7, column: 2 }],
    ["README.md", { path: "README.md" }],
    ["Makefile", { path: "Makefile" }],
    ["LICENSE", { path: "LICENSE" }],
    [".env.local", { path: ".env.local" }],
    ["paper.bib", { path: "paper.bib" }],
    ["/Users/me/pat-trace/", { path: "/Users/me/pat-trace/", isDirectory: true }],
    ["./assets/", { path: "./assets/", isDirectory: true }],
    ["C:\\work\\src\\", { path: "C:\\work\\src\\", isDirectory: true }],
    ["/Users/me/pat-trace", { path: "/Users/me/pat-trace" }],
    ["/etc/hosts", { path: "/etc/hosts" }],
    ["Containerfile", { path: "Containerfile" }],
    ["docker/gburn-amd.Dockerfile", { path: "docker/gburn-amd.Dockerfile" }],
    ["/Users/me/docker/gburn-amd.Dockerfile", { path: "/Users/me/docker/gburn-amd.Dockerfile" }],
    ["docker/Dockerfile.prod:12", { path: "docker/Dockerfile.prod", line: 12 }],
    ["Containerfile.dev", { path: "Containerfile.dev" }],
    ["kernels/attn.cu", { path: "kernels/attn.cu" }],
    ["include/attn.cuh:12", { path: "include/attn.cuh", line: 12 }],
    ["proto/user.proto", { path: "proto/user.proto" }],
    ["infra/main.tf", { path: "infra/main.tf" }],
    ["cmake/FindMori.cmake", { path: "cmake/FindMori.cmake" }],
    ["/etc/systemd/system/kubelet.service", { path: "/etc/systemd/system/kubelet.service" }],
    ["deploy/job.sbatch", { path: "deploy/job.sbatch" }],
    ["charts/app/templates/_helpers.tpl", { path: "charts/app/templates/_helpers.tpl" }],
    ["data/train.jsonl", { path: "data/train.jsonl" }],
    ["notebooks/eval.ipynb", { path: "notebooks/eval.ipynb" }],
    ["lib/server.rb", { path: "lib/server.rb" }],
    ["go.mod", { path: "go.mod" }],
    ["go.sum", { path: "go.sum" }],
    ["Jenkinsfile", { path: "Jenkinsfile" }],
  ])("parses %s", (source, expected) => {
    expect(parseFileReference(source)).toEqual(expected);
  });

  it.each([
    "plain text",
    "const value = 42",
    "a / b",
    "package/name",
    "1.2.3",
    "https://example.com/file.ts",
    "file.ts:0",
    "file.ts:10-5",
    "file.ts#L10-L5",
    "data.bin",
    "archive.zip",
    "photo.jpg",
    "src/file.unknown",
    "pat-trace",
    "notdockerfile.dev",
    "process.env",
    "np.sum",
    "np.diff",
    "this.props",
    "mock.patch",
    "self.cmd",
    "pyspark.ml",
    "this.el",
    "model.bin",
  ])(
    "does not classify %s as a file reference",
    (source) => {
      expect(parseFileReference(source)).toBeNull();
    },
  );
});

describe("sanitizeMermaidSvg", () => {
  it("keeps a simple svg root", () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4"/></svg>`;
    const cleaned = sanitizeMermaidSvg(svg);
    expect(cleaned).toContain("<svg");
    expect(cleaned).toContain("circle");
  });

  it("keeps non-breaking spaces in otherwise safe Mermaid SVG", () => {
    expect(sanitizeMermaidSvg('<svg xmlns="http://www.w3.org/2000/svg"><text>a b</text></svg>'))
      .toContain("a&nbsp;b");
  });

  it("removes implicit remote image loads from Mermaid SVG", () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg"><image href="https://example.com/tracker.png"/><a href="https://example.com/docs"><text>Docs</text></a></svg>';
    const cleaned = sanitizeMermaidSvg(svg);

    expect(cleaned).not.toContain("tracker.png");
    expect(cleaned).toContain("https://example.com/docs");
  });

  it("keeps html labels inside foreignObject (mermaid node text)", () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg"><foreignObject width="100" height="50">'
      + '<div xmlns="http://www.w3.org/1999/xhtml"><span class="nodeLabel">节点文字</span></div>'
      + "</foreignObject></svg>";
    const cleaned = sanitizeMermaidSvg(svg);

    expect(cleaned).toContain("节点文字");
    expect(cleaned).toContain("nodeLabel");
  });

  it("fails closed on non-svg payload", () => {
    expect(sanitizeMermaidSvg("<div onclick=\"alert(1)\">x</div>")).toBeNull();
    expect(sanitizeMermaidSvg("")).toBeNull();
  });
});

describe("sanitizePreviewHtml", () => {
  it("keeps static markup, styles, and https images", () => {
    const html = [
      "<style>.card{color:red}</style>",
      "<div class=\"card\" style=\"padding:4px\">hi</div>",
      "<img src=\"https://example.com/a.png\" alt=\"a\">",
    ].join("");
    const cleaned = sanitizePreviewHtml(html);

    expect(cleaned).toContain("class=\"card\"");
    expect(cleaned).toContain(".card{color:red}");
    expect(cleaned).toContain("https://example.com/a.png");
  });

  it("removes scripts, frames, and form controls", () => {
    const html = [
      "<script>alert(1)</script>",
      "<iframe src=\"https://evil.example\"></iframe>",
      "<form action=\"https://evil.example\"><input name=\"q\"></form>",
      "<div onclick=\"alert(1)\">ok</div>",
      "<a href=\"javascript:alert(1)\">x</a>",
    ].join("");
    const cleaned = sanitizePreviewHtml(html);

    expect(cleaned).not.toContain("<script");
    expect(cleaned).not.toContain("<iframe");
    expect(cleaned).not.toContain("<form");
    expect(cleaned).not.toContain("<input");
    expect(cleaned).not.toContain("onclick");
    expect(cleaned).not.toContain("javascript:");
    expect(cleaned).toContain("ok");
  });
});
