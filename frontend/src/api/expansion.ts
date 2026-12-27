import type * as T from './expansionTypes';
import { createExpansionMock } from './expansionMock';

export type ExpansionRequest = <R>(path: string, init?: RequestInit) => Promise<R>;
const key = encodeURIComponent;
const json = (method: string, body?: unknown): RequestInit => ({ method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });

/** The application injects its authenticated request function to keep one error/session path. */
export function createExpansionClient(request: ExpansionRequest, mockMode = false, mockUser?: () => Promise<{ id: string }>) {
  const call = mockMode ? createExpansionMock(mockUser) : request;
  const ws = (id: string) => '/workspaces/' + key(id);
  return {
    getCalendarEvents: () => call<T.CalendarEvent[]>('/calendar/events'),
    createCalendarEvent: (body: T.CalendarEventCreate) => call<T.CalendarEvent>('/calendar/events', json('POST', body)),
    updateCalendarEvent: (id: string, body: T.CalendarEventUpdate) => call<T.CalendarEvent>('/calendar/events/' + key(id), json('PATCH', body)),
    deleteCalendarEvent: (id: string) => call<void>('/calendar/events/' + key(id), json('DELETE')),
    getDueSoon: (days = 14) => call<T.DueFeed>('/home/due-soon?days=' + days),
    getCalendarItems: () => call<T.CalendarItems>('/calendar/items'),
    listCanvases: (wid: string) => call<T.CanvasDoc[]>(ws(wid) + '/canvas'),
    createCanvas: (wid: string, body: T.CanvasCreate) => call<T.CanvasDoc>(ws(wid) + '/canvas', json('POST', body)),
    updateCanvas: (wid: string, id: string, body: T.CanvasUpdate) => call<T.CanvasDoc>(ws(wid) + '/canvas/' + key(id), json('PATCH', body)),
    listChannels: () => call<T.Channel[]>('/channels'),
    createChannel: (body: { name: string; description?: string }) => call<T.Channel>('/channels', json('POST', body)),
    setChannelLocked: (id: string, locked: boolean) => call<T.Channel>('/channels/' + key(id) + '/lock?locked=' + locked, json('PATCH')),
    getChannelMessages: (id: string) => call<T.ChannelMessage[]>('/channels/' + key(id) + '/messages'),
    sendChannelMessage: (id: string, content: string) => call<T.ChannelMessage>('/channels/' + key(id) + '/messages', json('POST', { content })),
    getHuddle: (wid: string) => call<T.HuddleStatus>(ws(wid) + '/huddle'),
    listShares: (wid: string) => call<T.ShareLink[]>(ws(wid) + '/shares'),
    createShare: (wid: string, body: T.ShareCreate = {}) => call<T.ShareLink>(ws(wid) + '/shares', json('POST', body)),
    revokeShare: (wid: string, id: string) => call<void>(ws(wid) + '/shares/' + key(id), json('DELETE')),
    getPublicSnapshot: (slug: string) => call<T.PublicSnapshot>('/public/p/' + key(slug)),
    listNotifications: () => call<T.NotificationItem[]>('/notifications'),
    markNotificationRead: (id: string) => call<T.NotificationItem>('/notifications/' + key(id) + '/read', json('PATCH')),
    search: (q: string, kind?: string, signal?: AbortSignal) => call<T.SearchResponse>('/search?' + new URLSearchParams({ q, ...(kind ? { kind } : {}) }), { signal }),
    translate: (text: string, target_language: string) => call<T.Translation>('/translate', json('POST', { text, target_language })),
    listFlashcardDecks: (wid: string) => call<T.FlashcardDeck[]>(ws(wid) + '/flashcard-decks'),
    createFlashcardDeck: (wid: string, body: { title: string; description?: string; due_at?: string | null }) => call<T.FlashcardDeck>(ws(wid) + '/flashcard-decks', json('POST', body)),
    updateFlashcardDeck: (wid: string, id: string, body: { title?: string; description?: string; due_at?: string | null }) => call<T.FlashcardDeck>(ws(wid) + '/flashcard-decks/' + key(id), json('PATCH', body)),
    deleteFlashcardDeck: (wid: string, id: string) => call<void>(ws(wid) + '/flashcard-decks/' + key(id), json('DELETE')),
    generateFlashcards: (wid: string, body: T.FlashcardGenerate) => call<T.FlashcardDeck>(ws(wid) + '/flashcard-decks/generate', json('POST', body)),
    listFlashcards: (wid: string, id: string) => call<T.Flashcard[]>(ws(wid) + '/flashcard-decks/' + key(id) + '/cards'),
    createFlashcard: (wid: string, id: string, body: T.FlashcardCreate) => call<T.Flashcard>(ws(wid) + '/flashcard-decks/' + key(id) + '/cards', json('POST', body)),
    updateFlashcard: (wid: string, id: string, body: Partial<T.FlashcardCreate>) => call<T.Flashcard>(ws(wid) + '/flashcards/' + key(id), json('PATCH', body)),
    deleteFlashcard: (wid: string, id: string) => call<void>(ws(wid) + '/flashcards/' + key(id), json('DELETE')),
    reviewFlashcard: (wid: string, id: string, rating: number) => call<T.Flashcard>(ws(wid) + '/flashcards/' + key(id) + '/review', json('POST', { rating })),
    getFlashcardStats: (wid: string) => call<T.FlashcardStats>(ws(wid) + '/flashcards/stats'),
    exportFlashcards: (wid: string, id: string, fmt: 'csv' | 'tsv') => call<string>(ws(wid) + '/flashcard-decks/' + key(id) + '/export?fmt=' + fmt),
    listQuizzes: (wid: string) => call<T.Quiz[]>(ws(wid) + '/quizzes'),
    createQuiz: (wid: string, body: T.QuizCreate) => call<T.Quiz>(ws(wid) + '/quizzes', json('POST', body)),
    generateQuiz: (wid: string, body: T.QuizGenerate) => call<T.Quiz>(ws(wid) + '/quizzes/generate', json('POST', body)),
    deleteQuiz: (wid: string, id: string) => call<void>(ws(wid) + '/quizzes/' + key(id), json('DELETE')),
    listQuizQuestions: (wid: string, id: string) => call<T.QuizQuestion[]>(ws(wid) + '/quizzes/' + key(id) + '/questions'),
    createQuizQuestion: (wid: string, id: string, body: T.QuizQuestionCreate) => call<T.QuizQuestion>(ws(wid) + '/quizzes/' + key(id) + '/questions', json('POST', body)),
    startQuizAttempt: (wid: string, id: string) => call<T.QuizAttempt>(ws(wid) + '/quizzes/' + key(id) + '/attempts', json('POST')),
    submitQuizAttempt: (wid: string, id: string, answers: Record<string, number>) => call<T.QuizAttempt>(ws(wid) + '/attempts/' + key(id) + '/submit', json('POST', { answers })),
    saveMissedFlashcards: (wid: string, id: string) => call<{ saved_count: number; deck_id: string }>(ws(wid) + '/attempts/' + key(id) + '/save-missed-flashcards', json('POST')),
    listSlideDecks: (wid: string) => call<T.SlideDeck[]>(ws(wid) + '/slide-decks'),
    createSlideDeck: (wid: string, body: T.SlideDeckCreate) => call<T.SlideDeck>(ws(wid) + '/slide-decks', json('POST', body)),
    updateSlideDeck: (wid: string, id: string, body: Partial<T.SlideDeckCreate>) => call<T.SlideDeck>(ws(wid) + '/slide-decks/' + key(id), json('PATCH', body)),
    remixSlide: (wid: string, id: string, index: number, body: T.Slide) => call<T.SlideDeck>(ws(wid) + '/slide-decks/' + key(id) + '/slides/' + index + '/remix', json('POST', body)),
    deleteSlideDeck: (wid: string, id: string) => call<void>(ws(wid) + '/slide-decks/' + key(id), json('DELETE')),
  };
}

export type ExpansionClient = ReturnType<typeof createExpansionClient>;
