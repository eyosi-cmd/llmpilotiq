import type { AskPilotState } from '../hooks/useAskPilot';
import { BTN, CARD, WARN_BANNER } from '../lib/classes';
import { POLLINATIONS_MODEL } from '../lib/pollinations';
import { PRESET_QUESTIONS } from '../lib/sampleData';

interface AskPilotProps {
  pilot: AskPilotState;
}

export default function AskPilot({ pilot }: AskPilotProps): React.ReactElement {
  const { live, limitKind, rateWait, messages, question, setQuestion, asking, chatError, retryCountdown, ask } = pilot;
  const sendDisabled = asking || live === 'offline';

  return (
    <section className={CARD} aria-label="Ask Pilot">
      <h2 className="mb-1 text-[17px] font-bold">Ask Pilot — live model</h2>
      <p className="mb-3 text-sm text-muted">
        Model: {POLLINATIONS_MODEL} via Pollinations.ai. No API key, no sign-up. Status is live only when{' '}
        {POLLINATIONS_MODEL} is actually in the provider’s model list. About one reply every 45 seconds per network.
      </p>
      {live === 'offline' && (
        <div className={WARN_BANNER}>
          The model is offline right now: {POLLINATIONS_MODEL} was not in the provider’s model list, or could not be
          reached. Try again later. No answer will be faked.
        </div>
      )}
      {live === 'limited' && limitKind === 'rate' && (
        <div className={WARN_BANNER}>
          The model is busy right now. It allows about one reply every {rateWait} seconds. No answer was faked. Your
          question is back in the box — tap Ask to resend.
        </div>
      )}
      {live === 'limited' && limitKind !== 'rate' && (
        <div className={WARN_BANNER}>The daily limit was hit. No answer was faked. Try again later.</div>
      )}
      <div
        role="log"
        aria-label="Conversation with Pilot"
        tabIndex={0}
        className="my-3 flex max-h-[52dvh] flex-col gap-2.5 overflow-y-auto overscroll-contain pr-0.5"
      >
        {messages.length === 0 && (
          <p className="text-sm text-muted">Ask about the dashboard numbers, or what to test first.</p>
        )}
        {messages.map((m, i) => (
          <div
            key={i}
            className={`max-w-[96%] whitespace-pre-wrap rounded-xl border border-line px-3 py-2.5 text-sm ${
              m.role === 'pilot' ? 'self-start bg-accent-soft' : 'self-end bg-sunken'
            }`}
          >
            <strong>{m.role === 'pilot' ? 'Pilot' : 'You'}:</strong> {m.text}
            {m.ms !== undefined && (
              <div className="mt-1.5 text-xs text-muted">
                Reply in {m.ms} ms · {POLLINATIONS_MODEL}
              </div>
            )}
          </div>
        ))}
        {retryCountdown !== null && (
          <div
            aria-live="off"
            className="max-w-[96%] self-start whitespace-pre-wrap rounded-xl border border-line bg-accent-soft px-3 py-2.5 text-sm"
          >
            <strong>Pilot:</strong> Retrying in {retryCountdown}s…
          </div>
        )}
      </div>
      {chatError && <div className={WARN_BANNER}>{chatError}</div>}
      <div className="flex items-stretch gap-2">
        <label htmlFor="pilot-question" className="sr-only">
          Ask Pilot about this workload
        </label>
        <input
          id="pilot-question"
          value={question}
          autoComplete="off"
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing && e.keyCode !== 229) void ask(question);
          }}
          placeholder="Ask Pilot about this workload…"
          className="min-h-12 min-w-0 flex-1 rounded-[10px] border border-line bg-surface px-3 py-2.5 text-base"
        />
        <button
          type="button"
          className={`${BTN} min-w-16 shrink-0`}
          disabled={sendDisabled}
          onClick={() => void ask(question)}
        >
          {asking ? 'Asking…' : 'Ask'}
        </button>
      </div>
      <div className="mt-2.5 flex flex-col flex-wrap gap-2 sm:flex-row">
        {PRESET_QUESTIONS.map((preset) => (
          <button
            key={preset}
            type="button"
            onClick={() => void ask(preset)}
            disabled={sendDisabled}
            className="min-h-12 w-full rounded-[10px] border border-line bg-surface p-3 text-left text-[13px] disabled:cursor-wait disabled:opacity-55 sm:min-h-0 sm:w-auto sm:rounded-full sm:px-2.5 sm:py-1.5 sm:text-xs"
          >
            {preset}
          </button>
        ))}
      </div>
    </section>
  );
}
