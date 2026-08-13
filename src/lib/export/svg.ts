/**
 * SVG/PNG export for KernelX SQL → ER.
 *
 * Uses html-to-image to serialize the React Flow canvas as SVG or PNG.
 * The export captures the current viewport contents.
 */

import { toPng, toSvg } from 'html-to-image';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Trigger a browser download of a data URL.
 */
function downloadDataUrl(dataUrl: string, filename: string): void {
  const link = document.createElement('a');
  link.download = filename;
  link.href = dataUrl;
  link.click();
  link.remove();
}

/**
 * Get the React Flow viewport element from the container.
 * html-to-image needs the actual DOM node, not the ReactFlow wrapper.
 */
function getViewportElement(container: HTMLElement): HTMLElement | null {
  // The ReactFlow canvas renders into `.react-flow__renderer`
  return (
    (container.querySelector('.react-flow__renderer') as HTMLElement) ??
    container
  );
}

// ---------------------------------------------------------------------------
// Exports
// ---------------------------------------------------------------------------

export interface ExportOptions {
  /** Background color. Defaults to #0f172a (dark slate). */
  backgroundColor?: string;
  /** Scale factor (1 = 1x, 2 = 2x retina). Default: 2 for PNG, 1 for SVG. */
  pixelRatio?: number;
  /** File name without extension. */
  filename?: string;
}

/**
 * Export the ER diagram as an SVG file.
 *
 * @param container  The wrapper HTMLElement that contains the React Flow canvas.
 * @param options    Export options.
 */
export async function exportSvg(
  container: HTMLElement,
  options: ExportOptions = {}
): Promise<void> {
  const {
    backgroundColor = '#0f172a',
    filename = 'kernelx-er-diagram',
  } = options;

  const target = getViewportElement(container) ?? container;

  const dataUrl = await toSvg(target, {
    backgroundColor,
    style: {
      // Ensure the full diagram is captured without clipping
      overflow: 'visible',
    },
    filter: (node) => {
      // Exclude the React Flow controls and mini-map from export
      if (node instanceof HTMLElement) {
        if (
          node.classList.contains('react-flow__controls') ||
          node.classList.contains('react-flow__minimap') ||
          node.classList.contains('react-flow__panel')
        ) {
          return false;
        }
      }
      return true;
    },
  });

  downloadDataUrl(dataUrl, `${filename}.svg`);
}

/**
 * Export the ER diagram as a PNG file.
 *
 * @param container  The wrapper HTMLElement that contains the React Flow canvas.
 * @param options    Export options.
 */
export async function exportPng(
  container: HTMLElement,
  options: ExportOptions = {}
): Promise<void> {
  const {
    backgroundColor = '#0f172a',
    pixelRatio = 2,
    filename = 'kernelx-er-diagram',
  } = options;

  const target = getViewportElement(container) ?? container;

  const dataUrl = await toPng(target, {
    backgroundColor,
    pixelRatio,
    filter: (node) => {
      if (node instanceof HTMLElement) {
        if (
          node.classList.contains('react-flow__controls') ||
          node.classList.contains('react-flow__minimap') ||
          node.classList.contains('react-flow__panel')
        ) {
          return false;
        }
      }
      return true;
    },
  });

  downloadDataUrl(dataUrl, `${filename}.png`);
}
