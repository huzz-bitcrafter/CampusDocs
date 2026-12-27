import { scrollBehavior } from '../../utils/motion';
import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, BookmarkCheck, ExternalLink, Search, X } from 'lucide-react';
import { sourceFormat } from '../../utils/ragLogic';
import { apiClient } from '../../api/client';
import type { Citation, DocumentItem, DocumentPageContent, QuerySelectedContext } from '../../types/api';
import { PageControls } from './PageControls';
import { SelectionQuickBar } from './SelectionQuickBar';
import { parsePageLink } from '../home/quickPages';
import { YouTubeViewer } from './YouTubeViewer';

interface PdfViewerPaneProps {
  workspaceId: string;
  document: DocumentItem | null;
  pageNumber: number;
  highlightedCitation: Citation | null;
  onClearHighlightedCitation: () => void;
  onChangePage: (page: number) => void;
  onSelectionAction: (ctx: QuerySelectedContext) => void;
  onOpenUpload: () => void;
  locked?: boolean;
  aiEnabled?: boolean;
  onRefresh?: () => Promise<void>;
}

export function citedParagraphId(page: DocumentPageContent, citation: Citation) {
  if (page.document_id !== citation.document_id || page.page_number !== citation.page_number) return;
  const exact = page.paragraphs.find((p) => p.id === citation.paragraph_id);
  if (exact) return exact.id;
  // Retrieval chunks may span several paragraphs or provide only an excerpt.
  const excerpt = citation.excerpt.trim().replace(/\s+/g, ' ').slice(0, 56);
  const match = excerpt && page.paragraphs.find((paragraph) => {
    const text = paragraph.text.trim().replace(/\s+/g, ' ');
    return text.includes(excerpt) || (text.length >= 8 && excerpt.startsWith(text));
  });
  return match ? match.id : undefined;
}

export function SourceText({ text, query, plain }: { text: string; query: string; plain: boolean }) {
  // Keep text and Markdown as selectable React text nodes, including any HTML or links.
  const term = query.trim();
  const index = term ? text.toLowerCase().indexOf(term.toLowerCase()) : -1;
  return (
    <p className={`text-[13.5px] leading-[1.72] text-slate-700 [overflow-wrap:anywhere] ${plain ? 'whitespace-pre-wrap' : ''}`}>
      {index < 0 ? text : (
        <>
          {text.slice(0, index)}
          <mark className="rounded px-0.5 bg-amber-300 text-slate-900">
            {text.slice(index, index + term.length)}
          </mark>
          {text.slice(index + term.length)}
        </>
      )}
    </p>
  );
}

export function PdfViewerPane(props: PdfViewerPaneProps) {
  const doc = props.document;
  if (doc?.workspace_id === props.workspaceId && doc.source_type === 'youtube') {
    return <YouTubeViewer key={doc.id} doc={doc} pageNumber={props.pageNumber}
      citation={props.highlightedCitation?.document_id === doc.id ? props.highlightedCitation : null}
      onClearCitation={props.onClearHighlightedCitation} locked={props.locked} aiEnabled={props.aiEnabled}
      onOpenUpload={props.onOpenUpload} onRefresh={props.onRefresh} />;
  }
  return <PageViewer {...props} />;
}

function PageViewer({
  workspaceId,
  document,
  pageNumber,
  highlightedCitation,
  onClearHighlightedCitation,
  onChangePage,
  onSelectionAction,
  onOpenUpload,
}: PdfViewerPaneProps) {
  const activeDoc = document?.workspace_id === workspaceId ? document : null;
  const documentId = activeDoc?.id;
  const ready = activeDoc?.status === 'ready' || activeDoc?.status === 'low_quality_warning';
  const format = sourceFormat(activeDoc);
  const plain = format !== 'PDF';
  const article = activeDoc?.source_type === 'web' && activeDoc.source_url ? parsePageLink(activeDoc.source_url) : null;
  const name = activeDoc?.display_name || activeDoc?.original_filename;
  const [loaded, setLoaded] = useState<DocumentPageContent | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const pageContent = ready && loaded?.document_id === documentId && loaded?.page_number === pageNumber
    ? loaded : null;
  const citedId = highlightedCitation && pageContent ? citedParagraphId(pageContent, highlightedCitation) : undefined;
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
    setLoaded(null);
    setLoadFailed(false);
    setSelectionPopup(null);
    setSelectModeActive(false);
    if (scrollContainerRef.current) scrollContainerRef.current.scrollTop = 0;
    if (!documentId || !ready) return;
    let mounted = true;
    apiClient.getDocumentPage(workspaceId, documentId, pageNumber)
      .then((res) => {
        if (!mounted) return;
        if (res.document_id !== documentId || res.page_number !== pageNumber) setLoadFailed(true);
        else setLoaded(res);
      })
      .catch(() => {
        if (mounted) setLoadFailed(true);
      });
    return () => { mounted = false; };
  }, [workspaceId, documentId, pageNumber, ready, retry, activeDoc?.indexed_at]);

  useEffect(() => {
    if (!citedId) return;
    const el = window.document.getElementById(`pdf-para-${citedId}`);
    el?.scrollIntoView({ behavior: scrollBehavior(), block: 'center' });
  }, [citedId, highlightedCitation]);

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
    if (!activeDoc || !pageContent || !selectionPopup) return;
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

  const totalPages = Math.max(1, pageContent?.total_pages ?? activeDoc?.page_count ?? 1);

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
            placeholder="Find text on this page..."
            aria-label={`Find text on current ${format} page`}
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
            aria-label={`Close ${format} search`}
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
              No document open in viewer
            </p>
            <p className="text-[12px] text-[var(--text-secondary)] mt-1">
              Add a source or select one from the sidebar.
            </p>
            <button
              type="button"
              onClick={onOpenUpload}
              className="mt-4 px-3.5 py-2 rounded-lg bg-[var(--accent-primary)] text-white text-[12px] font-semibold hover:bg-[var(--accent-hover)] transition-colors"
            >
              Add source
            </button>
          </div>
        ) : !ready ? (
          <p role="status" className="my-auto text-[13px] text-[var(--text-secondary)]">
            {activeDoc.status === 'failed' ? activeDoc.error_message || 'This file could not be indexed.' : 'Indexing document…'}
          </p>
        ) : loadFailed ? (
          <div className="my-auto text-center text-[13px] text-[var(--text-primary)]">
            <p role="alert">Could not load page {pageNumber}.</p>
            <button type="button" className="underline mt-2" onClick={() => setRetry((n) => n + 1)}>
              Retry page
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
            {pageContent && selectionPopup && (
              <SelectionQuickBar
                top={selectionPopup.top}
                left={selectionPopup.left}
                onAction={handleQuickAction}
              />
            )}

            {/* Academic Paper Header */}
            <div className="px-7 sm:px-9 pt-6 pb-4 border-b border-slate-200 flex items-center justify-between gap-3 text-[11px] text-slate-500">
              <span className="truncate font-medium">
                {plain ? name : pageContent?.course_header ?? name}
              </span>
              {article && <a href={article.url} target="_blank" rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-blue-700 underline shrink-0">
                Open article <ExternalLink className="w-3 h-3" aria-hidden="true" />
              </a>}
              <span className="font-mono-code truncate text-slate-500">
                {plain ? format : name} · p.{pageNumber}
              </span>
            </div>

            {/* Low Quality Extraction Notice */}
            {!plain && pageContent?.quality_flag === 'sparse' && (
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
              {!pageContent ? (
                <div role="status" className="space-y-4 animate-pulse">
                  <span className="sr-only">Loading page…</span>
                  <div className="h-6 bg-slate-200 rounded w-3/4" />
                  <div className="h-4 bg-slate-100 rounded w-full" />
                  <div className="h-4 bg-slate-100 rounded w-11/12" />
                  <div className="h-4 bg-slate-100 rounded w-5/6" />
                </div>
              ) : (
                <>
                  {!plain && (
                    <div>
                    <p className="font-mono-code text-[10px] font-semibold tracking-wider text-blue-700 uppercase">
                      CampusDocs Indexed Lecture Sheet
                    </p>
                    <h1 className="text-[19px] font-bold text-slate-900 leading-snug mt-1">
                      {pageContent.section_title}
                    </h1>
                    </div>
                  )}

                  {pageContent.paragraphs.map((para, idx) => {
                    const isCitedParagraph = citedId === para.id;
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

                        <SourceText text={para.text} query={findQuery} plain={plain} />
                      </div>
                    );
                  })}
                </>
              )}
            </div>

            {/* Paper Footer */}
            <div className="px-7 sm:px-9 py-3.5 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-500">
              <span>{article ? article.host : plain ? (format === 'MD' ? 'Markdown source · UTF-8' : 'Plain text · UTF-8')
                : 'PyMuPDF Page-Preserving Extraction · Chunked 900/120'}</span>
              <div className="flex items-center gap-3">
                {!plain && !apiClient.isMockMode && (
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
        format={format}
        pageNumber={pageNumber}
        totalPages={totalPages}
        zoom={zoom}
        onZoomIn={() => setZoom((z) => Math.min(135, z + 10))}
        onZoomOut={() => setZoom((z) => Math.max(80, z - 10))}
        searchOpen={searchOpen}
        onToggleSearch={() => {
          if (searchOpen) setFindQuery('');
          setSearchOpen((o) => !o);
        }}
        selectModeActive={selectModeActive}
        onToggleSelectMode={handleToggleSelectMode}
        onPrevPage={() => onChangePage(Math.max(1, pageNumber - 1))}
        onNextPage={() => onChangePage(Math.min(totalPages, pageNumber + 1))}
      />
    </section>
  );
}
