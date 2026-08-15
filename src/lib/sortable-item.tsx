"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { ReactNode } from "react";

export function SortableItem({ id, children }: { id: string; children: ReactNode }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id,
  });

  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.5 : 1,
      }}
      className="flex items-stretch gap-1"
    >
      <button
        {...attributes}
        {...listeners}
        aria-label="순서 바꾸기"
        className="flex w-8 shrink-0 cursor-grab touch-none items-center justify-center text-[color:var(--muted)] active:cursor-grabbing"
      >
        <svg viewBox="0 0 20 20" width="16" height="16" fill="currentColor">
          <circle cx="6" cy="5" r="1.5" />
          <circle cx="6" cy="10" r="1.5" />
          <circle cx="6" cy="15" r="1.5" />
          <circle cx="14" cy="5" r="1.5" />
          <circle cx="14" cy="10" r="1.5" />
          <circle cx="14" cy="15" r="1.5" />
        </svg>
      </button>
      <div className="flex-1">{children}</div>
    </div>
  );
}
