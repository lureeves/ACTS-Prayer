import React from 'react';
import { isTauriEnvironment } from '../services/storage';

/**
 * Handles mouse down on window drag regions (e.g. title bar or header white space).
 * When clicking on interactive elements (buttons, links, inputs, or elements with .no-drag),
 * dragging is skipped so normal click interactions work seamlessly.
 */
export async function handleWindowDrag(e: React.MouseEvent) {
  // Only handle primary left click
  if (e.button !== 0) return;

  const target = e.target as HTMLElement | null;
  if (!target) return;

  // Do not initiate drag if user clicked directly on or inside interactive controls
  if (target.closest('button, a, input, textarea, select, [role="button"], .no-drag, [data-no-drag]')) {
    return;
  }

  if (isTauriEnvironment()) {
    try {
      const { getCurrentWindow } = await import('@tauri-apps/api/window');
      await getCurrentWindow().startDragging();
    } catch (err) {
      console.warn('Failed to start dragging window:', err);
    }
  }
}

/**
 * Handles double-click on header whitespace to toggle window maximize (macOS style).
 */
export async function handleWindowDoubleClick(e: React.MouseEvent) {
  const target = e.target as HTMLElement | null;
  if (!target) return;

  if (target.closest('button, a, input, textarea, select, [role="button"], .no-drag, [data-no-drag]')) {
    return;
  }

  if (isTauriEnvironment()) {
    try {
      const { getCurrentWindow } = await import('@tauri-apps/api/window');
      await getCurrentWindow().toggleMaximize();
    } catch (err) {
      console.warn('Failed to toggle maximize window:', err);
    }
  }
}
