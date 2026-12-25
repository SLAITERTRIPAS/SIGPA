import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas-pro';

export interface GeneratePdfOptions {
  title: string;
  fileName?: string;
  subtitle?: string;
  justifyText?: boolean;
}

const A4_WIDTH_MM = 210;
const A4_HEIGHT_MM = 297;
const MARGIN_X_MM = 12;
const MARGIN_TOP_MM = 12;
const MARGIN_BOTTOM_MM = 14;
const CONTENT_WIDTH_MM = A4_WIDTH_MM - MARGIN_X_MM * 2; // 186mm
const CONTENT_HEIGHT_MM = A4_HEIGHT_MM - MARGIN_TOP_MM - MARGIN_BOTTOM_MM; // 271mm

// Width at 96dpi for crisp A4 desktop rendering
const STAGING_WIDTH_PX = 820;
const PAGE_HEIGHT_PX = Math.floor(STAGING_WIDTH_PX * (CONTENT_HEIGHT_MM / CONTENT_WIDTH_MM)); // ~1194px

function normalizeCloneForPrint(cloneRoot: HTMLElement, justifyText: boolean) {
  cloneRoot.style.width = `${STAGING_WIDTH_PX}px`;
  cloneRoot.style.maxWidth = `${STAGING_WIDTH_PX}px`;
  cloneRoot.style.backgroundColor = '#ffffff';
  cloneRoot.style.color = '#0f172a';
  cloneRoot.style.boxSizing = 'border-box';
  cloneRoot.style.overflow = 'visible';
  cloneRoot.style.height = 'auto';
  cloneRoot.style.maxHeight = 'none';

  // Remove interactive / non-printable chrome
  const hiddenTargets = cloneRoot.querySelectorAll('.no-print, .print\\:hidden');
  hiddenTargets.forEach((node) => node.remove());

  // Reveal elements marked exclusively for print (e.g., DocumentHeader)
  const printOnlyElements = cloneRoot.querySelectorAll('.hidden.print\\:flex, .hidden.print\\:block, .print\\:flex, .print\\:block');
  printOnlyElements.forEach((node) => {
    const el = node as HTMLElement;
    if (el.classList.contains('hidden')) {
      el.classList.remove('hidden');
    }
    if (el.classList.contains('print:flex')) {
      el.style.display = 'flex';
    } else if (el.classList.contains('print:block')) {
      el.style.display = 'block';
    }
  });

  // Expand any clipped / scrollable panels or tables
  const allElements = cloneRoot.querySelectorAll('*');
  allElements.forEach((node) => {
    const el = node as HTMLElement;
    const style = window.getComputedStyle(el);
    if (
      style.overflow === 'auto' ||
      style.overflow === 'scroll' ||
      style.overflowY === 'auto' ||
      style.overflowY === 'scroll' ||
      style.overflowX === 'auto' ||
      el.className.toString().includes('max-h-')
    ) {
      el.style.maxHeight = 'none';
      el.style.overflow = 'visible';
      el.style.overflowY = 'visible';
      el.style.overflowX = 'visible';
    }
    if (el.style.position === 'sticky' || el.classList.contains('sticky')) {
      el.style.position = 'static';
    }
  });

  // Justify prose paragraphs & narrative text cleanly for official A4 printing
  if (justifyText) {
    const proseTargets = cloneRoot.querySelectorAll('p, li, dd, blockquote, .justify-text');
    proseTargets.forEach((node) => {
      const el = node as HTMLElement;
      const cls = el.className?.toString() || '';
      // Preserve explicit centered titles, right-aligned numeric cells, buttons, and table cells
      if (
        cls.includes('text-center') ||
        cls.includes('text-right') ||
        cls.includes('no-justify') ||
        el.closest('td, th, button')
      ) {
        return;
      }
      const textLen = (el.textContent || '').trim().length;
      if (textLen >= 20 || el.classList.contains('justify-text')) {
        el.style.textAlign = 'justify';
        el.style.textJustify = 'inter-word';
        el.style.lineHeight = el.style.lineHeight || '1.55';
      }
    });
  }
}

/**
 * Push rows/sections that straddle an A4 page break down to the start of the next page
 * so text lines and table rows are not sliced horizontally across pages.
 */
function insertSmartPageBreaks(stagingRoot: HTMLElement) {
  const rootRect = stagingRoot.getBoundingClientRect();
  const candidates = Array.from(
    stagingRoot.querySelectorAll('tr, section, .pdf-avoid-break, article')
  ) as HTMLElement[];

  for (const el of candidates) {
    if (!el.isConnected) continue;
    const rect = el.getBoundingClientRect();
    const height = rect.height;
    // Skip tiny elements or giant tables/wrappers taller than 80% of a page
    if (height <= 8 || height > PAGE_HEIGHT_PX * 0.8) continue;

    const topRel = rect.top - rootRect.top;
    const bottomRel = topRel + height;
    const startPage = Math.floor(topRel / PAGE_HEIGHT_PX);
    const endPage = Math.floor((bottomRel - 2) / PAGE_HEIGHT_PX);

    if (endPage > startPage) {
      const nextPageTop = (startPage + 1) * PAGE_HEIGHT_PX;
      const pushPx = Math.ceil(nextPageTop - topRel + 8);
      if (pushPx > 0 && pushPx < PAGE_HEIGHT_PX * 0.5) {
        if (el.tagName === 'TR') {
          const cells = Array.from(el.children) as HTMLElement[];
          cells.forEach((cell) => {
            const currentPad = parseFloat(window.getComputedStyle(cell).paddingTop) || 6;
            cell.style.paddingTop = `${currentPad + pushPx}px`;
          });
        } else {
          const currentMargin = parseFloat(window.getComputedStyle(el).marginTop) || 0;
          el.style.marginTop = `${currentMargin + pushPx}px`;
        }
      }
    }
  }
}

export async function generatePdfBlobFromElement(
  sourceElement: HTMLElement,
  options: GeneratePdfOptions
): Promise<{ blob: Blob; fileName: string; pageCount: number }> {
  const justifyText = options.justifyText !== false;
  const safeBaseName =
    (options.fileName || options.title || 'documento_sigpa')
      .replace(/[^a-zA-Z0-9_\-. ]/g, '')
      .replace(/\s+/g, '_')
      .slice(0, 72) || 'documento_sigpa';
  const finalFileName = safeBaseName.toLowerCase().endsWith('.pdf')
    ? safeBaseName
    : `${safeBaseName}.pdf`;

  const a4Pages = Array.from(sourceElement.querySelectorAll('.a4-page')) as HTMLElement[];

  // Case 1: Explicit A4 pages (e.g. Memória Descritiva)
  if (a4Pages.length > 0) {
    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
      compress: true,
    });

    const host = document.createElement('div');
    host.style.position = 'fixed';
    host.style.left = '-12000px';
    host.style.top = '0';
    host.style.width = '794px';
    host.style.backgroundColor = '#ffffff';
    host.style.zIndex = '-1';
    document.body.appendChild(host);

    try {
      for (let i = 0; i < a4Pages.length; i++) {
        const clonedPage = a4Pages[i].cloneNode(true) as HTMLElement;
        clonedPage.style.width = '794px';
        clonedPage.style.maxWidth = '794px';
        clonedPage.style.minHeight = '1123px';
        clonedPage.style.boxShadow = 'none';
        clonedPage.style.margin = '0';
        clonedPage.style.borderRadius = '0';

        if (justifyText) {
          clonedPage.querySelectorAll('p, li, dd, blockquote').forEach((node) => {
            const p = node as HTMLElement;
            const cls = p.className?.toString() || '';
            if (
              cls.includes('text-center') ||
              cls.includes('text-right') ||
              cls.includes('no-justify') ||
              p.closest('td, th, button')
            ) {
              return;
            }
            if ((p.textContent || '').trim().length >= 20) {
              p.style.textAlign = 'justify';
              p.style.textJustify = 'inter-word';
            }
          });
        }

        host.innerHTML = '';
        host.appendChild(clonedPage);

        const renderScale = a4Pages.length > 10 ? 1.5 : 2;
        const canvas = await html2canvas(clonedPage, {
          scale: renderScale,
          useCORS: true,
          backgroundColor: '#ffffff',
          logging: false,
          windowWidth: 794,
        });

        const imgData = canvas.toDataURL('image/jpeg', 0.94);
        if (i > 0) pdf.addPage('a4', 'portrait');
        const imgHeightMm = (canvas.height * A4_WIDTH_MM) / canvas.width;
        pdf.addImage(
          imgData,
          'JPEG',
          0,
          0,
          A4_WIDTH_MM,
          Math.min(A4_HEIGHT_MM, imgHeightMm)
        );
      }

      return {
        blob: pdf.output('blob'),
        fileName: finalFileName,
        pageCount: a4Pages.length,
      };
    } finally {
      host.remove();
    }
  }

  // Case 2: Standard report/document container -> justified A4 multi-page PDF
  const stagingHost = document.createElement('div');
  stagingHost.style.position = 'fixed';
  stagingHost.style.left = '-12000px';
  stagingHost.style.top = '0';
  stagingHost.style.width = `${STAGING_WIDTH_PX}px`;
  stagingHost.style.backgroundColor = '#ffffff';
  stagingHost.style.padding = '8px 12px';
  stagingHost.style.boxSizing = 'border-box';
  stagingHost.style.zIndex = '-1';
  document.body.appendChild(stagingHost);

  try {
    const cloned = sourceElement.cloneNode(true) as HTMLElement;
    normalizeCloneForPrint(cloned, justifyText);

    // Ensure there is an official header banner if DocumentHeader isn't present in the view
    const hasDocHeader = Boolean(cloned.querySelector('[data-pdf-doc-header="true"]'));
    if (!hasDocHeader && options.title) {
      const topBanner = document.createElement('div');
      topBanner.style.borderBottom = '2px solid #0b4b75';
      topBanner.style.paddingBottom = '10px';
      topBanner.style.marginBottom = '14px';
      topBanner.style.display = 'flex';
      topBanner.style.justifyContent = 'space-between';
      topBanner.style.alignItems = 'flex-end';
      topBanner.style.gap = '12px';

      const leftDiv = document.createElement('div');
      const sysLabel = document.createElement('div');
      sysLabel.textContent = 'SIGPA · Sistema de Gestão do Percurso Académico';
      sysLabel.style.fontSize = '10px';
      sysLabel.style.fontWeight = '700';
      sysLabel.style.color = '#0b4b75';
      sysLabel.style.textTransform = 'uppercase';
      sysLabel.style.letterSpacing = '0.04em';

      const titleEl = document.createElement('h2');
      titleEl.textContent = options.title;
      titleEl.style.fontSize = '16px';
      titleEl.style.fontWeight = '700';
      titleEl.style.color = '#0f172a';
      titleEl.style.margin = '2px 0 0 0';

      leftDiv.appendChild(sysLabel);
      leftDiv.appendChild(titleEl);

      if (options.subtitle) {
        const subEl = document.createElement('p');
        subEl.textContent = options.subtitle;
        subEl.style.fontSize = '11px';
        subEl.style.color = '#475569';
        subEl.style.margin = '3px 0 0 0';
        leftDiv.appendChild(subEl);
      }

      const rightDiv = document.createElement('div');
      rightDiv.style.fontSize = '10px';
      rightDiv.style.color = '#64748b';
      rightDiv.style.fontFamily = 'monospace';
      rightDiv.style.whiteSpace = 'nowrap';
      rightDiv.textContent = `Emitido em ${new Date().toLocaleDateString('pt-PT')}`;

      topBanner.appendChild(leftDiv);
      topBanner.appendChild(rightDiv);
      stagingHost.appendChild(topBanner);
    }

    stagingHost.appendChild(cloned);

    // Wait a tick for layout, then adjust page boundaries so rows aren't clipped
    await new Promise((resolve) => requestAnimationFrame(resolve));
    insertSmartPageBreaks(stagingHost);

    const fullCanvas = await html2canvas(stagingHost, {
      scale: 2,
      useCORS: true,
      backgroundColor: '#ffffff',
      logging: false,
      windowWidth: STAGING_WIDTH_PX,
    });

    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
      compress: true,
    });

    const scaleRatio = fullCanvas.width / STAGING_WIDTH_PX;
    const sliceHeightCanvasPx = Math.floor(PAGE_HEIGHT_PX * scaleRatio);
    const totalPages = Math.max(1, Math.ceil(fullCanvas.height / sliceHeightCanvasPx));

    for (let pageIdx = 0; pageIdx < totalPages; pageIdx++) {
      const sy = pageIdx * sliceHeightCanvasPx;
      const sliceH = Math.min(sliceHeightCanvasPx, fullCanvas.height - sy);
      if (sliceH <= 4) break;

      const sliceCanvas = document.createElement('canvas');
      sliceCanvas.width = fullCanvas.width;
      sliceCanvas.height = sliceH;
      const ctx = sliceCanvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);
        ctx.drawImage(
          fullCanvas,
          0,
          sy,
          fullCanvas.width,
          sliceH,
          0,
          0,
          fullCanvas.width,
          sliceH
        );
      }

      if (pageIdx > 0) pdf.addPage('a4', 'portrait');
      const imgData = sliceCanvas.toDataURL('image/jpeg', 0.94);
      const renderedHeightMm = (sliceH / sliceHeightCanvasPx) * CONTENT_HEIGHT_MM;

      pdf.addImage(
        imgData,
        'JPEG',
        MARGIN_X_MM,
        MARGIN_TOP_MM,
        CONTENT_WIDTH_MM,
        renderedHeightMm
      );

      // Footer cleanly stamped onto every A4 PDF page
      pdf.setFontSize(8);
      pdf.setTextColor(100, 116, 139);
      pdf.text(
        'SIGPA — Sistema de Gestão do Percurso Académico',
        MARGIN_X_MM,
        A4_HEIGHT_MM - 6
      );
      pdf.text(
        `Página ${pageIdx + 1} de ${totalPages}`,
        A4_WIDTH_MM - MARGIN_X_MM,
        A4_HEIGHT_MM - 6,
        { align: 'right' }
      );
    }

    return {
      blob: pdf.output('blob'),
      fileName: finalFileName,
      pageCount: totalPages,
    };
  } finally {
    stagingHost.remove();
  }
}
