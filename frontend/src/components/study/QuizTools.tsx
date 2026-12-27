import { useEffect, useState } from 'react';
import { apiClient } from '../../api/client';
import type { Quiz, QuizQuestion, QuizAttempt } from '../../api/expansionTypes';
import { field, button, primary, box, errorMessage } from './studyControls';
export function QuizTools({
  wid,
  active,
  initialId,
}: {
  wid: string;
  active: boolean;
  initialId?: string;
}) {
  const [confirmation, setConfirmation] = useState('');
  const [rows, setRows] = useState<Quiz[]>([]),
    [selected, setSelected] = useState<Quiz>(),
    [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [attempt, setAttempt] = useState<QuizAttempt>(),
    [answers, setAnswers] = useState<Record<string, number>>({}),
    [result, setResult] = useState<QuizAttempt>();
  const [hints, setHints] = useState<string[]>([]),
    [title, setTitle] = useState(''),
    [count, setCount] = useState(10),
    [limit, setLimit] = useState(0),
    [deadline, setDeadline] = useState(0),
    [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  useEffect(() => {
    if (active)
      void apiClient
        .listQuizzes(wid)
        .then(setRows)
        .catch((e) => setError(errorMessage(e)));
  }, [wid, active]);
  useEffect(() => {
    if (!active || !deadline || result) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [deadline, active, result]);
  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await task();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const open = async (quiz: Quiz) => {
    const [items, started] = await Promise.all([
      apiClient.listQuizQuestions(wid, quiz.id),
      apiClient.startQuizAttempt(wid, quiz.id),
    ]);
    setConfirmation('');
    setSelected(quiz);
    setQuestions(items);
    setAttempt(started);
    setAnswers({});
    setResult(undefined);
    setHints([]);
    setNow(Date.now());
    setDeadline(quiz.time_limit_sec ? Date.now() + quiz.time_limit_sec * 1000 : 0);
  };
  useEffect(() => {
    const quiz = rows.find((item) => item.id === initialId);
    if (active && quiz && !selected) void open(quiz).catch((e) => setError(errorMessage(e)));
  }, [initialId, active, rows]);
  const elapsed = deadline > 0 && now >= deadline;
  return (
    <div className="space-y-5">
      <div>
        <h3 className="text-lg font-semibold">Quiz practice</h3>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Test your understanding, then review your mistakes.
        </p>
      </div>
      <form
        className={box + ' flex flex-wrap gap-2'}
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            const quiz = await apiClient.generateQuiz(wid, {
              title: title || undefined,
              question_count: count,
              time_limit_sec: limit || undefined,
            });
            setRows((old) => [quiz, ...old]);
            await open(quiz);
          });
        }}
      >
        <input
          aria-label="Quiz title"
          className={field + ' flex-1 basis-48'}
          placeholder="Quiz title (optional)"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <select
          aria-label="Question count"
          className={field + ' max-w-36'}
          value={count}
          onChange={(e) => setCount(Number(e.target.value))}
        >
          {[5, 10, 20, 30].map((n) => (
            <option key={n} value={n}>
              {n} questions
            </option>
          ))}
        </select>
        <select
          aria-label="Quiz timer"
          className={field + ' max-w-36'}
          value={limit}
          onChange={(e) => setLimit(Number(e.target.value))}
        >
          <option value={0}>No timer</option>
          <option value={300}>5 minutes</option>
          <option value={600}>10 minutes</option>
        </select>
        <button disabled={busy} className={primary}>
          {busy ? 'Working…' : 'Generate quiz'}
        </button>
      </form>
      <div className="flex flex-wrap gap-2">
        {rows.map((quiz) => (
          <button
            key={quiz.id}
            type="button"
            className={button + (selected?.id === quiz.id ? ' bg-[var(--accent-soft)]' : '')}
            disabled={busy}
            onClick={() => void run(() => open(quiz))}
          >
            {quiz.title} · {quiz.question_count}
          </button>
        ))}
      </div>
      {!rows.length && (
        <p className="text-sm text-[var(--text-muted)]">
          Generate a quiz from your selected sources to start.
        </p>
      )}
      {selected && (
        <section className="space-y-4" aria-label="Quiz questions">
          <div className="flex flex-wrap gap-3 justify-between">
            <h4 className="font-semibold">{selected.title}</h4>
            {deadline > 0 && !result && (
              <p role="timer" className="text-sm tabular-nums">
                {elapsed
                  ? 'Time is up. Submit your answers.'
                  : Math.floor(Math.max(0, deadline - now) / 60000) +
                    ':' +
                    String(Math.floor(Math.max(0, deadline - now) / 1000) % 60).padStart(2, '0')}
              </p>
            )}
          </div>
          <p className="text-xs text-[var(--text-muted)]">
            {Object.keys(answers).length} of {questions.length} answered
          </p>
          {questions.map((q, i) => (
            <fieldset key={q.id} className={box + ' space-y-3'} disabled={!!result || elapsed || busy}>
              <legend className="px-1 font-medium text-sm">
                {i + 1}. {q.prompt}
              </legend>
              {q.options_json.map((option, index) => (
                <label
                  key={index}
                  className="flex items-start gap-3 rounded-lg border border-[var(--border-subtle)] p-3 text-sm has-checked:bg-[var(--accent-soft)]"
                >
                  <input
                    type="radio"
                    name={'question-' + q.id}
                    value={index}
                    checked={answers[q.id] === index}
                    onChange={() => setAnswers((old) => ({ ...old, [q.id]: index }))}
                  />
                  <span>{option}</span>
                </label>
              ))}
              {q.hint && (
                <>
                  <button
                    type="button"
                    className="text-xs underline"
                    onClick={() =>
                      setHints((old) =>
                        old.includes(q.id) ? old.filter((id) => id !== q.id) : [...old, q.id],
                      )
                    }
                  >
                    {hints.includes(q.id) ? 'Hide hint' : 'Show hint'}
                  </button>
                  {hints.includes(q.id) && (
                    <p className="text-sm text-[var(--text-secondary)]">{q.hint}</p>
                  )}
                </>
              )}
              {result && (
                <p className="text-sm text-[var(--text-secondary)]">
                  {result.missed_question_ids_json.includes(q.id)
                    ? 'Review this question. '
                    : 'Correct. '}
                  {q.explanation}
                </p>
              )}
            </fieldset>
          ))}
          {!result && attempt && (
            <button
              className={primary}
              disabled={busy}
              onClick={() =>
                void run(async () =>
                  setResult(await apiClient.submitQuizAttempt(wid, attempt.id, answers)),
                )
              }
            >
              Submit quiz
            </button>
          )}
          {result && (
            <div className={box + ' space-y-3'} role="status">
              <p className="text-xl font-semibold tabular-nums">
                {result.score_correct} / {result.score_total} · {result.score_pct}%
              </p>
              <p className="text-sm">{result.missed_question_ids_json.length} questions to review</p>
              <div className="flex flex-wrap gap-2">
                <button
                  className={button}
                  disabled={busy}
                  onClick={() => void run(() => open(selected))}
                >
                  Retake quiz
                </button>
                {result.missed_question_ids_json.length > 0 && (
                  <button
                    className={button}
                    disabled={busy}
                    onClick={() =>
                      void run(async () => {
                        const saved = await apiClient.saveMissedFlashcards(wid, result.id);
                        setConfirmation(saved.saved_count + ' questions saved in Quiz Mistakes.');
                      })
                    }
                  >
                    Save missed as flashcards
                  </button>
                )}
              </div>
            </div>
          )}
        </section>
      )}
      {confirmation && (
        <p role="status" className="text-sm text-[var(--status-success)]">
          {confirmation}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-[var(--status-error)]">
          {error}
        </p>
      )}
    </div>
  );
}
