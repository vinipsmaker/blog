// Compiles each blog post to a downloadable PDF after `astro build`.
// Writes `dist/article/<id>.pdf` next to the rendered post pages so GitHub Pages
// serves them at `/article/<id>.pdf` (under `base`) without extra configuration.

import {
  existsSync,
  mkdirSync,
  readdirSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { NodeCompiler } from "@myriaddreamin/typst-ts-node-compiler";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = process.env.PDF_OUT_DIR
  ? path.resolve(process.env.PDF_OUT_DIR)
  : path.join(root, "dist");
const contentDir = path.join(root, "content", "article");

function findPosts(dir, prefix = "") {
  const posts = [];
  for (const entry of readdirSync(dir).sort()) {
    const full = path.join(dir, entry);
    const rel = prefix ? `${prefix}/${entry}` : entry;
    if (statSync(full).isDirectory()) {
      posts.push(...findPosts(full, rel));
    } else if (entry.endsWith(".typ")) {
      posts.push({ id: rel.slice(0, -".typ".length), file: full });
    }
  }
  return posts;
}

function main() {
  if (!existsSync(outDir)) {
    throw new Error(
      `Output directory not found: ${outDir}. Run \`astro build\` first.`,
    );
  }

  const fontPaths = [path.join(root, "assets", "fonts")].filter((p) =>
    existsSync(p),
  );
  const compiler = NodeCompiler.create({
    workspace: root,
    ...(fontPaths.length ? { fontArgs: [{ fontPaths }] } : {}),
  });

  const posts = findPosts(contentDir);
  for (const { id, file } of posts) {
    const mtimeMs = statSync(file).mtimeMs;
    const res = compiler.compile({
      mainFilePath: file,
      inputs: { "pdf-download": "true" },
    });
    if (!res.result) {
      res.printDiagnostics();
      throw new Error(`Failed to compile PDF for ${id}`);
    }

    const pdf = compiler.pdf(res.result, {
      creationTimestamp: Math.floor(mtimeMs / 1000),
    });
    const pdfOut = path.join(outDir, "article", `${id}.pdf`);
    mkdirSync(path.dirname(pdfOut), { recursive: true });
    writeFileSync(pdfOut, pdf);
    console.log(`pdf: ${id}.pdf (${Math.round(pdf.length / 1024)} KB)`);
  }

  compiler.evictCache(0);
  console.log(`Generated ${posts.length} PDF download(s).`);
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}
