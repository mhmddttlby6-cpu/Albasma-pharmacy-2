import type {
  VisualElementOverride,
  VisualStorefrontPayload,
  VisualStorefrontVersion,
} from '../types/pharmacy';

export const EDITOR_COLOR_GROUPS: Array<{
  id: string;
  labelAr: string;
  colors: string[];
}> = [
  {
    id: 'neutrals',
    labelAr: 'الأبيض والحيادي',
    colors: ['#FFFFFF', '#F6F9FB', '#EFF4F7', '#E2EBF0', '#C3D5E0', '#879AA8', '#536878', '#354B5C'],
  },
  {
    id: 'blues',
    labelAr: 'الأزرق والسماوي',
    colors: ['#E8F4FA', '#CBE7F4', '#7EC2DE', '#2E95BA', '#1D6F8A', '#175A70', '#124663', '#0F2E47'],
  },
  {
    id: 'greens',
    labelAr: 'الأخضر والنعناعي',
    colors: ['#E7F6F0', '#C3E8D8', '#6EC4A3', '#2F9E7A', '#267E66', '#1E6652', '#174E3E', '#1E7A46'],
  },
  {
    id: 'reds',
    labelAr: 'الأحمر والوردي',
    colors: ['#FDF0F2', '#F8D5DC', '#E88FA3', '#C95472', '#9D4F6B', '#9E424F', '#C0392B', '#7A2029'],
  },
  {
    id: 'warm',
    labelAr: 'الأصفر والبرتقالي',
    colors: ['#FEF9E7', '#FCEAB4', '#F5CB5C', '#E09F3E', '#D97706', '#B45309', '#9A3412', '#EA580C'],
  },
  {
    id: 'purples',
    labelAr: 'البنفسجي',
    colors: ['#F5F0FA', '#E4D4F4', '#B794D6', '#8B5CF6', '#6C5B8B', '#5B21B6', '#4C1D95', '#3B0764'],
  },
  {
    id: 'darks',
    labelAr: 'الألوان الداكنة',
    colors: ['#1E3140', '#162634', '#0F2433', '#111827', '#18181B', '#1F2937', '#0F172A', '#000000'],
  },
];

const RECENT_COLORS_STORAGE_KEY = 'albasma_visual_editor_recent_colors_v1';
const SAFE_HEX_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

export function isValidHexColor(value: string): boolean {
  return SAFE_HEX_RE.test(String(value || '').trim());
}

export function loadRecentEditorColors(): string[] {
  try {
    const raw = window.localStorage.getItem(RECENT_COLORS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((c): c is string => typeof c === 'string' && isValidHexColor(c)).slice(0, 12);
  } catch {
    return [];
  }
}

export function pushRecentEditorColor(color: string, current: string[]): string[] {
  const clean = color.trim().toUpperCase();
  if (!isValidHexColor(clean)) return current;
  const next = [clean, ...current.filter((c) => c.toUpperCase() !== clean)].slice(0, 12);
  try {
    window.localStorage.setItem(RECENT_COLORS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore blocked storage
  }
  return next;
}

export function getVisualElementStyle(
  override: VisualElementOverride | undefined,
): React.CSSProperties {
  if (!override) return {};
  const style: React.CSSProperties = {};
  if (override.textColor && isValidHexColor(override.textColor)) style.color = override.textColor;
  if (override.bgColor && isValidHexColor(override.bgColor)) {
    style.backgroundColor = override.bgColor;
  }
  if (override.borderColor && isValidHexColor(override.borderColor)) {
    style.borderColor = override.borderColor;
    if (!style.borderStyle) style.borderStyle = 'solid';
    if (!style.borderWidth) style.borderWidth = '1px';
  }
  if (typeof override.fontSizePx === 'number' && Number.isFinite(override.fontSizePx)) {
    style.fontSize = `${Math.max(10, Math.min(56, Math.round(override.fontSizePx)))}px`;
  }
  if (typeof override.fontWeight === 'number' && Number.isFinite(override.fontWeight)) {
    style.fontWeight = Math.max(300, Math.min(900, Math.round(override.fontWeight / 100) * 100));
  }
  if (typeof override.borderRadiusPx === 'number' && Number.isFinite(override.borderRadiusPx)) {
    style.borderRadius = `${Math.max(0, Math.min(48, Math.round(override.borderRadiusPx)))}px`;
  }
  if (typeof override.widthPx === 'number' && override.widthPx > 0) {
    style.width = `${Math.max(24, Math.min(1200, Math.round(override.widthPx)))}px`;
  }
  if (typeof override.heightPx === 'number' && override.heightPx > 0) {
    style.minHeight = `${Math.max(20, Math.min(600, Math.round(override.heightPx)))}px`;
  }
  if (
    (typeof override.offsetX === 'number' && override.offsetX !== 0) ||
    (typeof override.offsetY === 'number' && override.offsetY !== 0)
  ) {
    const ox = Math.max(-400, Math.min(400, Math.round(override.offsetX || 0)));
    const oy = Math.max(-400, Math.min(400, Math.round(override.offsetY || 0)));
    style.transform = `translate(${ox}px, ${oy}px)`;
  }
  return style;
}

export function getVisualIconShapeClass(shape?: VisualElementOverride['iconShape']): string {
  switch (shape) {
    case 'circle':
      return 'rounded-full';
    case 'square':
      return 'rounded-none';
    case 'rounded':
      return 'rounded-2xl';
    default:
      return '';
  }
}

export function emptyVisualStorefrontPayload(): VisualStorefrontPayload {
  return {
    schemaVersion: 1,
    elements: {},
    sectionOrder: [],
    duplicates: [],
    updatedAt: new Date().toISOString(),
  };
}

export function createVersionSnapshot(
  label: string,
  payload: VisualStorefrontPayload,
): VisualStorefrontVersion {
  return {
    versionId: `ver-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    label,
    savedAt: new Date().toISOString(),
    payload: JSON.parse(JSON.stringify(payload)),
  };
}

export function isSafeVisualImageUrl(url: string | undefined): boolean {
  const trimmed = String(url || '').trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('//')) return false;
  return trimmed.startsWith('https://') || trimmed.startsWith('/');
}

/**
 * Pure undo/redo history stack reducer helpers used by both the visual editor UI and tests.
 */
export interface EditorHistoryStack<T> {
  past: T[];
  present: T;
  future: T[];
}

export function createHistoryStack<T>(initial: T): EditorHistoryStack<T> {
  return {past: [], present: initial, future: []};
}

export function pushHistory<T>(
  stack: EditorHistoryStack<T>,
  next: T,
  maxDepth = 40,
): EditorHistoryStack<T> {
  const past = [...stack.past, stack.present].slice(-maxDepth);
  return {past, present: next, future: []};
}

export function undoHistory<T>(stack: EditorHistoryStack<T>): EditorHistoryStack<T> {
  if (stack.past.length === 0) return stack;
  const previous = stack.past[stack.past.length - 1];
  const past = stack.past.slice(0, -1);
  return {past, present: previous, future: [stack.present, ...stack.future]};
}

export function redoHistory<T>(stack: EditorHistoryStack<T>): EditorHistoryStack<T> {
  if (stack.future.length === 0) return stack;
  const next = stack.future[0];
  const future = stack.future.slice(1);
  return {past: [...stack.past, stack.present], present: next, future};
}
