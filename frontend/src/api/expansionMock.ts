import { CampusDocsApiError } from '../types/api';
import type { ExpansionRequest } from './expansion';

type Row = Record<string, unknown> & { id: string };
type Database = Record<string, Row[]>;
const memory = new Map<string, Database>();
const now = () => new Date().toISOString();
const uid = () => crypto.randomUUID();
const error = (message: string, status = 404): never => {
  throw new CampusDocsApiError({ code: 'VALIDATION_ERROR', message }, status);
};

/** Demo persistence is isolated by the mock account, without making calls to production. */
export function createExpansionMock(user?: () => Promise<{ id: string }>): ExpansionRequest {
  return async <R>(path: string, init: RequestInit = {}) => {
    init.signal?.throwIfAborted();
    const owner = user ? (await user()).id : 'demo';
    const storageKey = 'campusdocs.expansion:' + owner;
    let database = memory.get(owner);
    if (!database) {
      try {
        database = JSON.parse(localStorage.getItem(storageKey) || '{}') as Database;
      } catch {
        database = {};
      }
      if (!database || typeof database !== 'object' || Array.isArray(database)) database = {};
      memory.set(owner, database);
    }
    const db = database;
    const rows = (table: string): Row[] => (Array.isArray(db[table]) ? db[table] : (db[table] = []));
    const save = () => {
      try {
        localStorage.setItem(storageKey, JSON.stringify(db));
      } catch {
        /* memory-only demo */
      }
    };
    const parsed = new URL(path, 'https://demo.local');
    const parts = parsed.pathname.split('/').filter(Boolean).map(decodeURIComponent);
    const method = init.method || 'GET';
    const body = typeof init.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : {};
    const workspaceId = parts[0] === 'workspaces' ? parts[1] : undefined;
    const local = workspaceId ? parts.slice(2) : parts;
    const collection = local[0];
    const id = local[1];
    const inWorkspace = (row: Row) => !workspaceId || row.workspace_id === workspaceId;
    const get = (table: string, rowId = id) =>
      rows(table).find((r) => r.id === rowId && inWorkspace(r)) ??
      error('This item is unavailable in your demo account.');
    const make = (table: string, defaults: Record<string, unknown> = {}) => {
      const row = {
        ...defaults,
        ...body,
        id: uid(),
        workspace_id: workspaceId ?? null,
        created_at: now(),
        updated_at: now(),
      };
      rows(table).unshift(row);
      return row;
    };
    const update = (table: string) => Object.assign(get(table), body, { updated_at: now() });
    const remove = (table: string) => {
      const row = get(table);
      db[table] = rows(table).filter((r) => r !== row);
    };
    let result: unknown;

    if (parts[0] === 'search') {
      const query = parsed.searchParams.get('q') || '';
      const kind = parsed.searchParams.get('kind');
      const kinds: Record<string, string> = {
        'flashcard-decks': 'flashcard',
        flashcards: 'flashcard',
        quizzes: 'quiz',
        'slide-decks': 'page',
        canvas: 'page',
        notes: 'note',
      };
      result = {
        query,
        results: Object.entries(db)
          .flatMap(([table, values]) => {
            if (!Array.isArray(values) || !kinds[table] || (kind && kinds[table] !== kind)) return [];
            return values
              .filter((row) =>
                String([row.title, row.front, row.markdown_mirror].join(' '))
                  .toLowerCase()
                  .includes(query.toLowerCase()),
              )
              .map((row) => ({
                kind: kinds[table],
                id: row.id,
                deck_id: row.deck_id,
                workspace_id: row.workspace_id,
                title: row.title || row.front,
                snippet: row.back || row.markdown_mirror || row.description || '',
              }));
          })
          .slice(0, 30),
      };
    } else if (parts[0] === 'home') {
      result = { days: Number(parsed.searchParams.get('days') || 14), items: [] };
    } else if (parts[0] === 'calendar') {
      if (parts[1] === 'items') {
        result = { events: rows('events').map((row) => ({ ...row, kind: 'event' })), due_items: [] };
      } else if (parts[1] === 'events') {
        const eventId = parts[2];
        if (method === 'GET') result = rows('events');
        else if (method === 'POST') {
          if (Date.parse(String(body.ends_at)) < Date.parse(String(body.starts_at)))
            error('The event must end after it starts.', 422);
          const row = {
            ...body,
            description: body.description || '',
            all_day: !!body.all_day,
            workspace_id: body.workspace_id || null,
            owner_id: owner,
            id: uid(),
            created_at: now(),
            updated_at: now(),
          };
          rows('events').push(row);
          result = row;
        } else {
          const row = rows('events').find((r) => r.id === eventId) ?? error('Event not found.');
          if (method === 'DELETE') db.events = rows('events').filter((r) => r !== row);
          else result = Object.assign(row, body, { updated_at: now() });
        }
      }
    } else if (
      collection === 'summaries' ||
      (collection === 'notes' && local[2] === 'index-as-source')
    ) {
      error('Generating summaries and indexing notes require the live API.', 400);
    } else if (collection === 'notes') {
      const kind = parsed.searchParams.get('kind');
      if (local[2] === 'export') result = get('notes').markdown_mirror;
      else if (method === 'GET')
        result = id
          ? get('notes')
          : rows('notes').filter((row) => inWorkspace(row) && (!kind || row.note_kind === kind));
      else if (method === 'DELETE') remove('notes');
      else {
        const row: Row = id
          ? update('notes')
          : make('notes', {
              note_kind: 'note',
              blocks_json: [],
              markdown_mirror: '',
              citations_json: [],
              generation_config_json: {},
              version_group_id: null,
              version_number: 1,
              status: 'ready',
              error_message: null,
              indexed_document_id: null,
            });
        if (typeof body.markdown === 'string') row.markdown_mirror = body.markdown;
        delete row.markdown;
        result = row;
      }
    } else if (collection === 'notifications') {
      if (id) {
        result = get('notifications');
        Object.assign(result as object, { is_read: true });
      } else result = rows('notifications');
    } else if (collection === 'translate') {
      error('Translation uses the live model. Connect the live API to translate.', 400);
    } else if (collection === 'public') {
      error('Public links require the live API. Demo data stays in this browser account.', 400);
    } else if (collection === 'huddle') {
      result = {
        workspace_id: workspaceId,
        webrtc_configured: false,
        message: 'Live huddles are unavailable in demo mode.',
        active_session_id: null,
      };
    } else if (collection === 'shares') {
      if (method === 'GET') result = rows('shares').filter(inWorkspace);
      else if (method === 'POST') error('Publishing a public link requires the live API.', 400);
      else remove('shares');
    } else if (collection === 'canvas') {
      if (method === 'GET') result = rows('canvas').filter(inWorkspace);
      else if (method === 'POST')
        result = make('canvas', {
          title: 'Canvas',
          nodes_json: [],
          edges_json: [],
          viewport_json: {},
          version: 1,
        });
      else {
        const row = get('canvas');
        if (row.version !== body.version)
          throw new CampusDocsApiError(
            { code: 'VALIDATION_ERROR', message: 'Canvas was updated. Reload before saving.' },
            409,
          );
        result = Object.assign(row, body, { version: Number(row.version) + 1, updated_at: now() });
      }
    } else if (collection === 'channels') {
      if (!id)
        result =
          method === 'GET'
            ? rows('channels')
            : make('channels', { owner_id: owner, description: '', is_locked: false });
      else if (local[2] === 'lock') {
        result = get('channels');
        Object.assign(result as object, { is_locked: parsed.searchParams.get('locked') === 'true' });
      } else {
        get('channels');
        if (method === 'GET') result = rows('channelMessages').filter((r) => r.channel_id === id);
        else {
          if (!String(body.content || '').trim()) error('Write a message first.', 422);
          const row = {
            id: uid(),
            channel_id: id,
            user_id: owner,
            content: String(body.content).trim(),
            created_at: now(),
          };
          rows('channelMessages').push(row);
          result = row;
        }
      }
    } else if (collection === 'flashcards' && id === 'stats') {
      const cards = rows('flashcards').filter(inWorkspace);
      const heatmap: Record<string, number> = {};
      for (const review of rows('reviews').filter(inWorkspace)) {
        const day = String(review.created_at).slice(0, 10);
        heatmap[day] = (heatmap[day] || 0) + 1;
      }
      result = {
        daily_goal: 20,
        reviewed_today: heatmap[now().slice(0, 10)] || 0,
        streak_days: 0,
        due_now: cards.filter((r) => Date.parse(String(r.due_at)) <= Date.now()).length,
        buckets: Object.fromEntries(
          ['new', 'learning', 'almost', 'solid'].map((b) => [
            b,
            cards.filter((r) => r.bucket === b).length,
          ]),
        ),
        heatmap,
      };
    } else if (['flashcard-decks', 'quizzes'].includes(collection) && id === 'generate') {
      error('Generation uses the live model. Connect the live API or add items manually.', 400);
    } else if (collection === 'flashcard-decks' && local[2] === 'export') {
      get('flashcard-decks');
      const separator = parsed.searchParams.get('fmt') === 'tsv' ? '\t' : ',';
      const quote = (value: unknown) => '"' + String(value ?? '').replaceAll('"', '""') + '"';
      const content = rows('flashcards')
        .filter((r) => r.deck_id === id && inWorkspace(r))
        .map((r) =>
          [r.front, r.back, r.card_type, r.explanation, ((r.tags_json as string[]) || []).join(' ')]
            .map(quote)
            .join(separator),
        );
      if (separator === ',')
        content.unshift(['front', 'back', 'card_type', 'explanation', 'tags'].join(','));
      result = content.join('\n');
    } else if (collection === 'flashcard-decks' && local[2] === 'cards') {
      const deck = get('flashcard-decks');
      if (method === 'GET')
        result = rows('flashcards').filter((r) => r.deck_id === id && inWorkspace(r));
      else {
        result = make('flashcards', {
          deck_id: id,
          card_type: 'basic',
          explanation: '',
          citations_json: [],
          tags_json: [],
          state: 'new',
          stability: 0,
          difficulty: 0,
          elapsed_days: 0,
          scheduled_days: 0,
          reps: 0,
          lapses: 0,
          bucket: 'new',
          due_at: now(),
          last_reviewed_at: null,
        });
        (result as Row).tags_json = body.tags || [];
        deck.card_count = Number(deck.card_count) + 1;
        deck.due_count = Number(deck.due_count) + 1;
      }
    } else if (collection === 'flashcards') {
      if (local[2] === 'review') {
        const card = get('flashcards');
        const days = Math.max(1, Number(body.rating));
        result = Object.assign(card, {
          bucket: days >= 3 ? 'solid' : 'learning',
          reps: Number(card.reps) + 1,
          scheduled_days: days,
          due_at: new Date(Date.now() + days * 86400000).toISOString(),
          last_reviewed_at: now(),
        });
        rows('reviews').push({ id: uid(), workspace_id: workspaceId, created_at: now() });
      } else if (method === 'DELETE') remove('flashcards');
      else result = update('flashcards');
    } else if (collection === 'quizzes' && local[2] === 'questions') {
      const quiz = get('quizzes');
      if (method === 'GET') result = rows('questions').filter((r) => r.quiz_id === id && inWorkspace(r));
      else {
        result = make('questions', {
          quiz_id: id,
          sort_order: quiz.question_count,
          qtype: 'mcq',
          options_json: body.options,
          hint: '',
          explanation: '',
          citations_json: [],
        });
        quiz.question_count = Number(quiz.question_count) + 1;
      }
    } else if (collection === 'quizzes' && local[2] === 'attempts') {
      get('quizzes');
      result = make('attempts', {
        quiz_id: id,
        answers_json: {},
        score_correct: 0,
        score_total: 0,
        score_pct: 0,
        missed_question_ids_json: [],
        submitted_at: null,
      });
    } else if (collection === 'attempts') {
      const attempt = get('attempts');
      if (local[2] === 'save-missed-flashcards') {
        const missed = attempt.missed_question_ids_json as string[];
        const deck = make('flashcard-decks', {
          title: 'Quiz Mistakes',
          description: '',
          due_at: null,
          card_count: missed.length,
          due_count: missed.length,
          status: 'ready',
        });
        for (const question of rows('questions').filter((q) => missed.includes(q.id))) {
          rows('flashcards').push({
            id: uid(),
            workspace_id: workspaceId,
            deck_id: deck.id,
            front: question.prompt,
            back: (question.options_json as string[])[Number(question.correct_index)],
            bucket: 'new',
            due_at: now(),
            created_at: now(),
          });
        }
        result = { saved_count: missed.length, deck_id: deck.id };
      } else {
        const answers = body.answers as Record<string, number>;
        const questions = rows('questions').filter((q) => q.quiz_id === attempt.quiz_id);
        const missed = questions.filter((q) => answers[q.id] !== q.correct_index);
        const correct = questions.length - missed.length;
        result = Object.assign(attempt, {
          answers_json: answers,
          score_correct: correct,
          score_total: questions.length,
          score_pct: questions.length ? (correct / questions.length) * 100 : 0,
          missed_question_ids_json: missed.map((q) => q.id),
          submitted_at: now(),
        });
      }
    } else if (collection === 'slide-decks' && local[2] === 'slides') {
      const deck = get('slide-decks');
      const slides = structuredClone(deck.slides_json) as Record<string, unknown>[];
      const index = Number(local[3]);
      if (!slides[index]) error('Slide not found.');
      slides[index] = { ...slides[index], ...body };
      deck.slides_json = slides;
      result = deck;
    } else if (['flashcard-decks', 'quizzes', 'slide-decks'].includes(collection)) {
      if (method === 'GET') result = rows(collection).filter(inWorkspace);
      else if (method === 'DELETE') remove(collection);
      else if (method === 'PATCH') result = update(collection);
      else
        result = make(collection, {
          title: '',
          description: '',
          card_count: 0,
          due_count: 0,
          question_count: 0,
          status: 'ready',
          due_at: null,
          time_limit_sec: null,
          difficulty: 'medium',
          question_type: 'mcq',
          theme_key: 'slate',
          slides_json: [],
          citations_json: [],
          media_artifact_id: null,
        });
    } else error('This action is unavailable in demo mode.', 400);
    save();
    return structuredClone(result) as R;
  };
}
