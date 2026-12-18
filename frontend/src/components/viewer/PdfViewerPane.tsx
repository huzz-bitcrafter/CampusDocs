import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, BookmarkCheck, ExternalLink, Search, X } from 'lucide-react';
import { apiClient } from '../../api/client';
import type { Citation, DocumentItem, DocumentPageContent, QuerySelectedContext } from '../../types/api';
import { PageControls } from './PageControls';
import { SelectionQuickBar } from './SelectionQuickBar';

interface PdfViewerPaneProps {
  workspaceId: string;
  document: DocumentItem | null;
  pageNumber: number;
  highlightedCitation: Citation | null;
  onClearHighlightedCitation: () => void;
  onChangePage: (page: number) => void;
  onSelectionAction: (ctx: QuerySelectedContext) => void;
  onOpenUpload: () => void;
}

export function PdfViewerPane({
  workspaceId,
  document: activeDoc,
  pageNumber,
  highlightedCitation,
  onClearHighlightedCitation,
  onChangePage,
  onSelectionAction,
  onOpenUpload,
}: PdfViewerPaneProps) {
  const [pageContent, setPageContent] = useState<DocumentPageContent | null>(null);
  const [loading, setLoading] = useState(false);
  const [zoom, setZoom] = useState(100);
  const [searchOpen, setSearchOpen] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [selectModeActive, setSelectModeActive] = useState(false);

  const [selectionPopup, setSelectionPopup] = useState<{
    text: string;
    top: number;
    left: number;
  } | null>(null);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const sheetRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!activeDoc || activeDoc.workspace_id !== workspaceId) {
      setPageContent(null);
      return;
    }
    let mounted = true;
    setLoading(true);
    apiClient
      .getDocumentPage(workspaceId, activeDoc.id, pageNumber)
      .then((res) => {
        if (mounted) {
          setPageContent(res);
          setSelectionPopup(null);
        }
      })
      .catch(() => {
        if (mounted) setPageContent(null);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [workspaceId, activeDoc, pageNumber]);

  // Scroll smoothly to cited paragraph when citation jump triggers
  useEffect(() => {
    if (!highlightedCitation?.paragraph_id || !pageContent) return;
    const el = window.document.getElementById(`pdf-para-${highlightedCitation.paragraph_id}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [highlightedCitation, pageContent]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectionPopup(null);
        setSelectModeActive(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleMouseUp = () => {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sheetRef.current) {
      return;
    }
    const text = sel.toString().trim();
    if (text.length < 8) return;
    const range = sel.getRangeAt(0);
    if (!sheetRef.current.contains(range.commonAncestorContainer)) return;

    const rangeRect = range.getBoundingClientRect();
    const sheetRect = sheetRef.current.getBoundingClientRect();
    setSelectionPopup({
      text: text.slice(0, 260),
      top: Math.max(8, rangeRect.top - sheetRect.top - 48),
      left: Math.min(
        sheetRect.width - 140,
        Math.max(140, rangeRect.left - sheetRect.left + rangeRect.width / 2)
      ),
    });
  };

  const handleToggleSelectMode = () => {
    const next = !selectModeActive;
    setSelectModeActive(next);
    if (next && pageContent && pageContent.paragraphs.length > 0) {
      const samplePara = pageContent.paragraphs[0];
      const paraEl = window.document.getElementById(`pdf-para-${samplePara.id}`);
      const topPos = paraEl && sheetRef.current ? Math.max(12, paraEl.offsetTop - 46) : 164;
      setSelectionPopup({
        text: samplePara.text.slice(0, 200),
        top: topPos,
        left: sheetRef.current ? sheetRef.current.clientWidth / 2 : 240,
      });
    } else {
      setSelectionPopup(null);
    }
  };

  const handleQuickAction = (action: 'Explain' | 'Summarise' | 'Key Points') => {
    if (!activeDoc || !selectionPopup) return;
    onSelectionAction({
      document_id: activeDoc.id,
      file_name: activeDoc.original_filename,
      page_number: pageNumber,
      excerpt: selectionPopup.text,
      action,
    });
    setSelectionPopup(null);
    setSelectModeActive(false);
    window.getSelection()?.removeAllRanges();
  };

  const renderSearchHighlightedText = (text: string) => {
    const q = findQuery.trim();
    if (!q) return text;
    const lower = text.toLowerCase();
    const idx = lower.indexOf(q.toLowerCase());
    if (idx === -1) return text;
    return (
      <>
        {text.slice(0, idx)}
        <mark className="rounded px-0.5 bg-amber-300 text-slate-900">
          {text.slice(idx, idx + q.length)}
        </mark>
        {text.slice(idx + q.length)}
      </>
    );
  };

  const totalPages = Math.max(1, activeDoc?.page_count ?? pageContent?.total_pages ?? 1);

  return (
    <section
      aria-label="Document viewer"
      className="flex flex-col h-full min-w-0 overflow-hidden"
      style={{ backgroundColor: 'var(--bg-viewer)' }}
    >
      {/* Cited Passage Jump Banner */}
      {highlightedCitation && activeDoc && highlightedCitation.document_id === activeDoc.id && (
        <div
          className="px-3.5 py-2 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2 text-[12px] shrink-0"
          style={{ backgroundColor: 'var(--accent-soft)' }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <BookmarkCheck className="w-4 h-4 shrink-0 text-[var(--accent-primary)]" />
            <span className="font-mono-code font-semibold text-[var(--citation-text)] shrink-0">
              [{highlightedCitation.index}] p. {highlightedCitation.page_number}
            </span>
            <span className="text-[var(--text-primary)] truncate">
              {highlightedCitation.excerpt}
            </span>
          </div>
          <button
            type="button"
            onClick={onClearHighlightedCitation}
            aria-label="Clear citation highlight"
            className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Inline Search Bar */}
      {searchOpen && (
        <div className="px-3.5 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] flex items-center gap-2 shrink-0">
          <Search className="w-3.5 h-3.5 text-[var(--text-muted)]" />
          <input
            type="text"
            value={findQuery}
            onChange={(e) => setFindQuery(e.target.value)}
            placeholder="Find text on current PDF page..."
            aria-label="Find text on current PDF page"
            autoFocus
            className="flex-1 bg-transparent text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          {findQuery && (
            <button
              type="button"
              onClick={() => setFindQuery('')}
              className="text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              Clear
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setSearchOpen(false);
              setFindQuery('');
            }}
            aria-label="Close PDF search"
            className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Scrollable PDF Sheet Canvas */}
      <div
        ref={scrollContainerRef}
        className="flex-1 overflow-y-auto px-4 sm:px-6 pt-5 pb-12 flex justify-center items-start"
      >
        {!activeDoc ? (
          <div className="my-auto text-center max-w-xs py-12">
            <p className="text-[14px] font-semibold text-[var(--text-primary)]">
              No PDF open in viewer
            </p>
            <p className="text-[12px] text-[var(--text-secondary)] mt-1">
              Upload a course PDF or select one from the sidebar to inspect pages side-by-side.
            </p>
            <button
              type="button"
              onClick={onOpenUpload}
              className="mt-4 px-3.5 py-2 rounded-lg bg-[var(--accent-primary)] text-white text-[12px] font-semibold hover:bg-[var(--accent-hover)] transition-colors"
            >
              Upload PDF
            </button>
          </div>
        ) : (
          <div
            ref={sheetRef}
            onMouseUp={handleMouseUp}
            className="relative w-full max-w-[660px] rounded-sm bg-white text-[#111827] border border-slate-200 dark:border-slate-700/80 transition-transform origin-top select-text"
            style={{
              boxShadow: '0 4px 20px rgba(15, 23, 42, 0.08)',
              transform: zoom === 100 ? undefined : `scale(${zoom / 100})`,
              marginBottom: zoom > 100 ? `${(zoom - 100) * 5}px` : undefined,
            }}
          >
            {/* Floating Explain | Summarise | Key Points Toolbar */}
            {selectionPopup && (
              <SelectionQuickBar
                top={selectionPopup.top}
                left={selectionPopup.left}
                onAction={handleQuickAction}
              />
            )}

            {/* Academic Paper Header */}
            <div className="px-7 sm:px-9 pt-6 pb-4 border-b border-slate-200 flex items-center justify-between gap-3 text-[11px] text-slate-500">
              <span className="truncate font-medium">
                {pageContent?.course_header ?? activeDoc.original_filename}
              </span>
              <span className="font-mono-code shrink-0 text-slate-400">
                {activeDoc.original_filename} · p.{pageNumber}
              </span>
            </div>

            {/* Low Quality Extraction Notice */}
            {pageContent?.quality_flag === 'sparse' && (
              <div className="mx-7 sm:mx-9 mt-4 px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-[12px] flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />
                <span>
                  Low-quality text extraction flag on this page. Verify formulas directly against
                  the original PDF file.
                </span>
              </div>
            )}

            {/* Page Body */}
            <div className="px-7 sm:px-9 py-6 space-y-5 min-h-[540px]">
              {loading && !pageContent ? (
                <div className="space-y-4 animate-pulse">
                  <div className="h-6 bg-slate-200 rounded w-3/4" />
                  <div className="h-4 bg-slate-100 rounded w-full" />
                  <div className="h-4 bg-slate-100 rounded w-11/12" />
                  <div className="h-4 bg-slate-100 rounded w-5/6" />
                </div>
              ) : pageContent ? (
                <>
                  <div>
                    <p className="font-mono-code text-[10px] font-semibold tracking-wider text-blue-700 uppercase">
                      CampusDocs Indexed Lecture Sheet
                    </p>
                    <h1 className="text-[19px] font-bold text-slate-900 leading-snug mt-1">
                      {pageContent.section_title}
                    </h1>
                  </div>

                  {pageContent.paragraphs.map((para, idx) => {
                    const isCitedParagraph =
                      highlightedCitation &&
                      highlightedCitation.document_id === activeDoc.id &&
                      highlightedCitation.page_number === pageNumber &&
                      (highlightedCitation.paragraph_id === para.id ||
                        (!highlightedCitation.paragraph_id && idx === 0));

                    const isSampleSelected = selectModeActive && idx === 0;

                    return (
                      <div
                        key={para.id}
                        id={`pdf-para-${para.id}`}
                        className={`space-y-2 transition-colors ${
                          isCitedParagraph
                            ? 'pdf-citation-highlight px-3 py-2.5 -mx-3'
                            : isSampleSelected
                              ? 'bg-blue-50 ring-1 ring-blue-300 rounded px-3 py-2.5 -mx-3'
                              : para.isCallout
                                ? 'bg-slate-50 border border-slate-200 rounded-lg p-3.5'
                                : ''
                        }`}
                      >
                        {para.heading && (
                          <h2 className="text-[14px] font-bold text-slate-900">
                            {para.heading}
                          </h2>
                        )}

                        {para.diagramLines && (
                          <pre className="font-mono-code text-[11px] leading-5 bg-slate-900 text-slate-100 rounded-lg p-3.5 overflow-x-auto my-2">
                            {para.diagramLines.join('\n')}
                          </pre>
                        )}

                        {para.tableHeaders && para.tableRows && (
                          <div className="overflow-x-auto my-2 border border-slate-200 rounded-md">
                            <table className="w-full text-left border-collapse text-[12px]">
                              <thead>
                                <tr className="bg-slate-100 border-b border-slate-200">
                                  {para.tableHeaders.map((h) => (
                                    <th key={h} className="px-3 py-2 font-semibold text-slate-800">
                                      {h}
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody>
                                {para.tableRows.map((row, rIdx) => (
                                  <tr
                                    key={rIdx}
                                    className="border-b last:border-b-0 border-slate-200"
                                  >
                                    {row.map((cell, cIdx) => (
                                      <td
                                        key={cIdx}
                                        className={`px-3 py-2 text-slate-700 ${
                                          cIdx === 0 ? 'font-mono-code font-semibold text-slate-900' : ''
                                        }`}
                                      >
                                        {cell}
                                      </td>
                                    ))}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}

                        <p className="text-[13.5px] leading-[1.72] text-slate-700">
                          {renderSearchHighlightedText(para.text)}
                        </p>
                      </div>
                    );
                  })}
                </>
              ) : null}
            </div>

            {/* Paper Footer */}
            <div className="px-7 sm:px-9 py-3.5 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-500">
              <span>PyMuPDF Page-Preserving Extraction · Chunked 900/120</span>
              <div className="flex items-center gap-3">
                {!apiClient.isMockMode && (
                  <a
                    href={apiClient.getDocumentFileUrl(workspaceId, activeDoc.id)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-blue-600 hover:underline font-medium"
                  >
                    Raw PDF <ExternalLink className="w-3 h-3" />
                  </a>
                )}
                <span className="font-mono-code text-slate-500">
                  Page {pageNumber} of {totalPages}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom PDF Controls Bar */}
      <PageControls
        pageNumber={pageNumber}
        totalPages={totalPages}
        zoom={zoom}
        onZoomIn={() => setZoom((z) => Math.min(135, z + 10))}
        onZoomOut={() => setZoom((z) => Math.max(80, z - 10))}
        searchOpen={searchOpen}
        onToggleSearch={() => setSearchOpen((o) => !o)}
        selectModeActive={selectModeActive}
        onToggleSelectMode={handleToggleSelectMode}
        onPrevPage={() => onChangePage(Math.max(1, pageNumber - 1))}
        onNextPage={() => onChangePage(Math.min(totalPages, pageNumber + 1))}
      />
    </section>
  );
}
