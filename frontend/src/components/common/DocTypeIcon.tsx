import { AudioLines, BookOpen, FilePen, FileText, Image, Megaphone, PenLine, ScanLine, Table2 } from "lucide-react";
import type { DocType } from "@/types";

const ICONS = {
  policy: FileText,
  manual: BookOpen,
  circular: Megaphone,
  endorsement: FilePen,
  scan: ScanLine,
  handwritten: PenLine,
  image: Image,
  audio: AudioLines,
  spreadsheet: Table2,
} as const;

export function DocTypeIcon({ type, className = "h-4 w-4" }: { type: DocType; className?: string }) {
  const Icon = ICONS[type];
  return <Icon className={className} aria-hidden="true" />;
}
