import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { CONFIG } from "./config.ts";
import { assertWorkspaceRoot, safeProjectName } from "./security/paths.ts";
import { listProjects, upsertProject } from "./db.ts";
import { audit } from "./security/audit.ts";
import { gitAvailable, gitInit } from "./fs/git.ts";
import type { Project, ProviderId } from "@shared/types";

/**
 * Project lifecycle: creating a project from a template, or adopting a folder
 * that already exists inside the workspace root.
 */

export type ProjectTemplate = "empty" | "react-ts" | "node-ts" | "python";

export interface CreateProjectInput {
  name: string;
  description?: string;
  template?: ProjectTemplate;
  preferredProvider?: ProviderId;
}

/** Turn an arbitrary display name into a filesystem-safe slug. */
export function slugify(name: string): string {
  const slug = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  return slug || "project";
}

/** Create a project directory, write its starter files and persist metadata. */
export async function createProject(input: CreateProjectInput): Promise<Project> {
  const name = safeProjectName(input.name);
  const slug = slugify(name);
  const rootPath = assertWorkspaceRoot(path.join(CONFIG.workspaceRoot, slug));

  if (fs.existsSync(rootPath) && fs.readdirSync(rootPath).length > 0) {
    throw new Error(`A non-empty directory already exists at ${rootPath}.`);
  }
  fs.mkdirSync(rootPath, { recursive: true });

  const template = input.template ?? "empty";
  for (const file of templateFiles(template, name)) {
    const dest = path.join(rootPath, file.path);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, file.content, "utf8");
  }

  const now = new Date().toISOString();
  const project: Project = {
    id: crypto.randomUUID(),
    name,
    rootPath,
    description: input.description,
    createdAt: now,
    updatedAt: now,
    preferredProvider: input.preferredProvider,
    autoHandoff: true,
  };
  upsertProject(project);

  if (await gitAvailable()) {
    await gitInit(rootPath);
  }

  audit({
    actor: "omni-dev",
    action: "project.create",
    target: rootPath,
    outcome: "allowed",
    detail: `template=${template}`,
  });
  return project;
}

/** Adopt an existing directory inside the workspace root as a project. */
export async function openExistingProject(input: {
  rootPath: string;
  name?: string;
  description?: string;
}): Promise<Project> {
  const rootPath = assertWorkspaceRoot(path.resolve(input.rootPath));
  if (!fs.existsSync(rootPath) || !fs.statSync(rootPath).isDirectory()) {
    throw new Error(`Not a directory: ${rootPath}`);
  }

  const existing = listProjects().find((p) => path.resolve(p.rootPath) === rootPath);
  const now = new Date().toISOString();
  const project: Project = {
    id: existing?.id ?? crypto.randomUUID(),
    name: input.name ?? existing?.name ?? path.basename(rootPath),
    rootPath,
    description: input.description ?? existing?.description,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    preferredProvider: existing?.preferredProvider,
    autoHandoff: existing?.autoHandoff ?? true,
  };
  upsertProject(project);

  audit({ actor: "omni-dev", action: "project.open", target: rootPath, outcome: "allowed" });
  return project;
}

/** Starter files for a template. Each file is intentionally short but valid. */
export function templateFiles(
  template: ProjectTemplate,
  name: string,
): Array<{ path: string; content: string }> {
  switch (template) {
    case "react-ts":
      return reactTsFiles(slugify(name), name);
    case "node-ts":
      return nodeTsFiles(slugify(name), name);
    case "python":
      return pythonFiles(name);
    case "empty":
    default:
      return [{ path: "README.md", content: `# ${name}\n\nCreated with Omni Dev.\n` }];
  }
}

function reactTsFiles(slug: string, title: string): Array<{ path: string; content: string }> {
  return [
    {
      path: "package.json",
      content: `{
  "name": "${slug}",
  "private": true,
  "version": "0.0.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc && vite build",
    "preview": "vite preview"
  },
  "dependencies": {
    "react": "^18.3.1",
    "react-dom": "^18.3.1"
  },
  "devDependencies": {
    "@types/react": "^18.3.23",
    "@types/react-dom": "^18.3.7",
    "@vitejs/plugin-react": "^4.3.4",
    "typescript": "^5.8.3",
    "vite": "^5.4.19"
  }
}
`,
    },
    {
      path: "index.html",
      content: `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${title}</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
`,
    },
    {
      path: "tsconfig.json",
      content: `{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "jsx": "react-jsx",
    "strict": true,
    "noEmit": true,
    "skipLibCheck": true,
    "esModuleInterop": true,
    "resolveJsonModule": true,
    "isolatedModules": true,
    "types": ["vite/client"]
  },
  "include": ["src"]
}
`,
    },
    {
      path: "vite.config.ts",
      content: `import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
});
`,
    },
    {
      path: "src/main.tsx",
      content: `import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./index.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
`,
    },
    {
      path: "src/App.tsx",
      content: `import { useState } from "react";

export default function App() {
  const [count, setCount] = useState(0);

  return (
    <main className="app">
      <h1>${title}</h1>
      <p>Edit src/App.tsx and save to reload.</p>
      <button onClick={() => setCount((value) => value + 1)}>count is {count}</button>
    </main>
  );
}
`,
    },
    {
      path: "src/index.css",
      content: `:root {
  color-scheme: light dark;
  font-family: system-ui, -apple-system, "Segoe UI", sans-serif;
}

body {
  margin: 0;
}

.app {
  max-width: 640px;
  margin: 4rem auto;
  padding: 0 1rem;
}
`,
    },
    {
      path: "README.md",
      content: `# ${title}

A Vite + React + TypeScript project created with Omni Dev.

## Getting started

\`\`\`bash
npm install
npm run dev
\`\`\`

## Scripts

- \`npm run dev\` — start the dev server
- \`npm run build\` — type-check and build for production
- \`npm run preview\` — preview the production build
`,
    },
  ];
}

function nodeTsFiles(slug: string, title: string): Array<{ path: string; content: string }> {
  return [
    {
      path: "package.json",
      content: `{
  "name": "${slug}",
  "private": true,
  "version": "0.0.0",
  "type": "module",
  "scripts": {
    "build": "tsc",
    "start": "node dist/index.js",
    "dev": "tsx src/index.ts"
  },
  "devDependencies": {
    "@types/node": "^22.16.5",
    "tsx": "^4.19.2",
    "typescript": "^5.8.3"
  }
}
`,
    },
    {
      path: "tsconfig.json",
      content: `{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "outDir": "dist",
    "rootDir": "src",
    "strict": true,
    "skipLibCheck": true,
    "esModuleInterop": true,
    "types": ["node"]
  },
  "include": ["src"]
}
`,
    },
    {
      path: "src/index.ts",
      content: `export function greet(name: string): string {
  return "Hello, " + name + "!";
}

console.log(greet("${title}"));
`,
    },
    {
      path: "README.md",
      content: `# ${title}

A Node.js + TypeScript project created with Omni Dev.

## Getting started

\`\`\`bash
npm install
npm run dev
\`\`\`

## Scripts

- \`npm run dev\` — run the entry point with tsx
- \`npm run build\` — compile to \`dist/\`
- \`npm start\` — run the compiled output
`,
    },
  ];
}

function pythonFiles(title: string): Array<{ path: string; content: string }> {
  return [
    {
      path: "main.py",
      content: `def main() -> None:
    print("Hello from ${title}!")


if __name__ == "__main__":
    main()
`,
    },
    {
      path: "requirements.txt",
      content: `# Add runtime dependencies here, one per line (e.g. requests==2.32.3).
`,
    },
    {
      path: "README.md",
      content: `# ${title}

A Python project created with Omni Dev.

## Getting started

\`\`\`bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python3 main.py
\`\`\`
`,
    },
  ];
}
