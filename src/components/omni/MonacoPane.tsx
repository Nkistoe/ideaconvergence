import { useCallback } from "react";
import Editor, { DiffEditor, type Monaco } from "@monaco-editor/react";
import type { editor } from "monaco-editor";

import { cn } from "@/lib/utils";

/** Custom violet-on-near-black theme matching the Omni palette. */
const THEME_NAME = "omni-dark";

function defineTheme(monaco: Monaco) {
  monaco.editor.defineTheme(THEME_NAME, {
    base: "vs-dark",
    inherit: true,
    rules: [
      { token: "comment", foreground: "6f6a8a", fontStyle: "italic" },
      { token: "keyword", foreground: "c4b5fd" },
      { token: "string", foreground: "a7e8c0" },
      { token: "number", foreground: "f0abfc" },
      { token: "type", foreground: "8bd3ff" },
      { token: "type.identifier", foreground: "8bd3ff" },
      { token: "tag", foreground: "f0abfc" },
      { token: "attribute.name", foreground: "c4b5fd" },
      { token: "delimiter", foreground: "9a92b8" },
      { token: "identifier", foreground: "e6e2f5" },
    ],
    colors: {
      "editor.background": "#0b0812",
      "editor.foreground": "#e6e2f5",
      "editorLineNumber.foreground": "#4b4663",
      "editorLineNumber.activeForeground": "#c4b5fd",
      "editor.selectionBackground": "#8b5cf655",
      "editor.inactiveSelectionBackground": "#8b5cf633",
      "editor.lineHighlightBackground": "#ffffff08",
      "editorCursor.foreground": "#c4b5fd",
      "editorIndentGuide.background1": "#ffffff10",
      "editorIndentGuide.activeBackground1": "#8b5cf640",
      "editorWidget.background": "#120d20",
      "editorWidget.border": "#8b5cf633",
      "scrollbarSlider.background": "#8b5cf633",
      "scrollbarSlider.hoverBackground": "#8b5cf655",
      "minimap.background": "#0b0812",
      "diffEditor.insertedTextBackground": "#1f7a4d40",
      "diffEditor.removedTextBackground": "#a12b4b40",
      "diffEditor.insertedLineBackground": "#1f7a4d22",
      "diffEditor.removedLineBackground": "#a12b4b22",
    },
  });
}

export interface MonacoPaneProps {
  value: string;
  language?: string;
  path?: string;
  readOnly?: boolean;
  onChange?: (value: string) => void;
  /** When set, a unified diff editor is shown (original vs. modified). */
  original?: string | null;
  height?: string;
  className?: string;
  onSave?: () => void;
}

const BASE_OPTIONS: editor.IStandaloneEditorConstructionOptions = {
  fontSize: 13,
  fontFamily: "JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, monospace",
  lineHeight: 1.6,
  minimap: { enabled: false },
  scrollBeyondLastLine: false,
  smoothScrolling: true,
  padding: { top: 12, bottom: 12 },
  renderLineHighlight: "line",
  automaticLayout: true,
  tabSize: 2,
  scrollbar: { verticalScrollbarSize: 10, horizontalScrollbarSize: 10, useShadows: false },
  overviewRulerBorder: false,
  roundedSelection: true,
  cursorBlinking: "smooth",
};

/**
 * Thin wrapper over `@monaco-editor/react` used for both the read-only
 * dashboard preview and the full IDE editor. Pass `original` to switch into a
 * unified diff view.
 */
export function MonacoPane({
  value,
  language = "plaintext",
  path,
  readOnly = false,
  onChange,
  original,
  height = "100%",
  className,
  onSave,
}: MonacoPaneProps) {
  const isDiff = original !== undefined && original !== null;

  const handleMount = useCallback(
    (instance: editor.IStandaloneCodeEditor) => {
      if (onSave) {
        instance.addCommand(2048 | 49 /* Ctrl+S */, () => onSave());
        instance.addCommand(2048 | 36 /* Cmd+S */, () => onSave());
      }
    },
    [onSave],
  );

  const options: editor.IStandaloneEditorConstructionOptions = {
    ...BASE_OPTIONS,
    readOnly,
    domReadOnly: readOnly,
  };

  return (
    <div className={cn("h-full w-full overflow-hidden bg-[#0b0812]", className)}>
      {isDiff ? (
        <DiffEditor
          height={height}
          language={language}
          original={original ?? ""}
          modified={value}
          theme={THEME_NAME}
          beforeMount={defineTheme}
          options={{
            ...BASE_OPTIONS,
            readOnly: true,
            renderSideBySide: false,
            renderOverviewRuler: false,
            glyphMargin: false,
            folding: false,
          }}
        />
      ) : (
        <Editor
          height={height}
          path={path}
          language={language}
          value={value}
          theme={THEME_NAME}
          beforeMount={defineTheme}
          onMount={handleMount}
          onChange={(next) => onChange?.(next ?? "")}
          options={options}
          loading={<div className="p-4 font-mono text-xs text-omni-muted">Loading editor…</div>}
        />
      )}
    </div>
  );
}
