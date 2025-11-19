'use client';

import { useMemo, useState } from "react";
import {
  AnswerMap,
  AnswerValue,
  Question,
} from "@/lib/questions";
import { buildNarrative, calculateProgress, selectNextQuestion } from "@/lib/agent";
import type { AgentDecision } from "@/lib/agent";
import styles from "@/app/page.module.css";

type DraftAnswer =
  | { type: "choice"; value: string }
  | { type: "multi"; value: string[] }
  | { type: "scale"; value: number }
  | { type: "text"; value: string };

interface HistoryItem {
  id: string;
  question: Question;
  answer: AnswerValue;
  timestamp: number;
}

const toAnswerValue = (draft: DraftAnswer): AnswerValue => {
  switch (draft.type) {
    case "choice":
      return { type: "choice", value: draft.value };
    case "multi":
      return { type: "multi", value: [...draft.value] };
    case "scale":
      return { type: "scale", value: draft.value };
    case "text":
      return { type: "text", value: draft.value.trim() };
  }
};

const initializeDraft = (question: Question): DraftAnswer => {
  switch (question.type) {
    case "choice":
      return {
        type: "choice",
        value: question.options?.[0]?.value ?? "",
      };
    case "multi":
      return {
        type: "multi",
        value: [],
      };
    case "scale":
      return {
        type: "scale",
        value: question.min ?? 0,
      };
    case "text":
      return {
        type: "text",
        value: "",
      };
  }
};

const isDraftValid = (draft: DraftAnswer): boolean => {
  switch (draft.type) {
    case "choice":
      return Boolean(draft.value);
    case "multi":
      return draft.value.length > 0;
    case "scale":
      return typeof draft.value === "number";
    case "text":
      return draft.value.trim().length > 2;
  }
};

export function Questionnaire() {
  const [answers, setAnswers] = useState<AnswerMap>({});
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [askedIds, setAskedIds] = useState<string[]>([]);
  const [draftStates, setDraftStates] = useState<Record<string, DraftAnswer>>(
    {}
  );
  const decision: AgentDecision = useMemo(
    () => selectNextQuestion(answers, askedIds),
    [answers, askedIds]
  );
  const currentQuestion = decision.question;
  const draft = useMemo<DraftAnswer | null>(() => {
    if (!currentQuestion) {
      return null;
    }
    const existing = draftStates[currentQuestion.id];
    if (!existing) {
      return initializeDraft(currentQuestion);
    }
    if (existing.type === "multi") {
      return {
        type: "multi",
        value: [...existing.value],
      };
    }
    return existing;
  }, [currentQuestion, draftStates]);

  const narrative = useMemo(() => buildNarrative(answers), [answers]);
  const progress = useMemo(() => calculateProgress(answers), [answers]);
  const isComplete = decision.completed;

  const updateDraft = (next: DraftAnswer) => {
    if (!currentQuestion) {
      return;
    }
    setDraftStates((prev) => ({
      ...prev,
      [currentQuestion.id]: next,
    }));
  };

  const handleSubmit = () => {
    if (!currentQuestion || !draft || !isDraftValid(draft)) {
      return;
    }

    const answerValue = toAnswerValue(draft);
    const nextAnswers: AnswerMap = {
      ...answers,
      [currentQuestion.id]: answerValue,
    };

    setAnswers(nextAnswers);
    setHistory((prev) => [
      {
        id: currentQuestion.id,
        question: currentQuestion,
        answer: answerValue,
        timestamp: Date.now(),
      },
      ...prev,
    ]);
    setAskedIds((prev) => [...prev, currentQuestion.id]);
    setDraftStates((prev) => {
      const next = { ...prev };
      delete next[currentQuestion.id];
      return next;
    });
  };

  const handleChipToggle = (value: string) => {
    if (
      !currentQuestion ||
      currentQuestion.type !== "multi" ||
      !draft ||
      draft.type !== "multi"
    ) {
      return;
    }

    const next = new Set(draft.value);
    if (next.has(value)) {
      next.delete(value);
    } else {
      next.add(value);
    }

    updateDraft({
      type: "multi",
      value: Array.from(next),
    });
  };

  const renderChoice = () => {
    if (
      !currentQuestion ||
      currentQuestion.type !== "choice" ||
      !draft ||
      draft.type !== "choice"
    ) {
      return null;
    }

    return (
      <div className={styles["choice-grid"]}>
        {currentQuestion.options?.map((option) => {
          const isActive = draft.value === option.value;
          return (
            <button
              key={option.value}
              type="button"
              className={
                isActive
                  ? `${styles.chip} ${styles["chip-active"]}`
                  : styles.chip
              }
              onClick={() =>
                updateDraft({
                  type: "choice",
                  value: option.value,
                })
              }
            >
              <span>{option.label}</span>
              {option.description && (
                <small className={styles["chip-description"]}>
                  {option.description}
                </small>
              )}
            </button>
          );
        })}
      </div>
    );
  };

  const renderMulti = () => {
    if (
      !currentQuestion ||
      currentQuestion.type !== "multi" ||
      !draft ||
      draft.type !== "multi"
    ) {
      return null;
    }

    return (
      <div className={styles["choice-grid"]}>
        {currentQuestion.options?.map((option) => {
          const isActive = draft.value.includes(option.value);
          return (
            <button
              key={option.value}
              type="button"
              className={
                isActive
                  ? `${styles.chip} ${styles["chip-active"]}`
                  : styles.chip
              }
              onClick={() => handleChipToggle(option.value)}
            >
              <span>{option.label}</span>
              {option.description && (
                <small className={styles["chip-description"]}>
                  {option.description}
                </small>
              )}
            </button>
          );
        })}
      </div>
    );
  };

  const renderScale = () => {
    if (
      !currentQuestion ||
      currentQuestion.type !== "scale" ||
      !draft ||
      draft.type !== "scale"
    ) {
      return null;
    }

    const min = currentQuestion.min ?? 0;
    const max = currentQuestion.max ?? 10;
    const step = currentQuestion.step ?? 1;

    return (
      <div className={styles["slider-wrapper"]}>
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={draft.value}
          onChange={(event) =>
            updateDraft({
              type: "scale",
              value: Number(event.target.value),
            })
          }
        />
        <div className={styles["slider-labels"]}>
          <span>{min}</span>
          <span className={styles["slider-value"]}>{draft.value}</span>
          <span>{max}</span>
        </div>
      </div>
    );
  };

  const renderText = () => {
    if (
      !currentQuestion ||
      currentQuestion.type !== "text" ||
      !draft ||
      draft.type !== "text"
    ) {
      return null;
    }

    return (
      <textarea
        rows={4}
        className={styles["text-area"]}
        placeholder="Capture the client's words and site context..."
        value={draft.value}
        onChange={(event) =>
          updateDraft({
            type: "text",
            value: event.target.value,
          })
        }
      />
    );
  };

  const renderQuestionForm = () => {
    if (!currentQuestion) {
      return null;
    }

    switch (currentQuestion.type) {
      case "choice":
        return renderChoice();
      case "multi":
        return renderMulti();
      case "scale":
        return renderScale();
      case "text":
        return renderText();
      default:
        return null;
    }
  };

  const renderHistoryItem = (item: HistoryItem) => {
    const { question, answer } = item;
    const answerText = (() => {
      switch (answer.type) {
        case "choice":
          return (
            question.options?.find((option) => option.value === answer.value)
              ?.label ?? answer.value
          );
        case "multi":
          return answer.value
            .map((value) => {
              return (
                question.options?.find((option) => option.value === value)
                  ?.label ?? value
              );
            })
            .join(", ");
        case "scale":
          return `${answer.value}/10`;
        case "text":
          return answer.value;
      }
    })();

    return (
      <div key={item.id} className={styles["history-card"]}>
        <h4>{question.prompt}</h4>
        <p>{answerText}</p>
        <time>
          {new Date(item.timestamp).toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          })}
        </time>
      </div>
    );
  };

  return (
    <div className={styles.layout}>
      <section className={`${styles.panel} ${styles["panel-primary"]}`}>
        <header className={styles["panel-header"]}>
          <div>
            <p className={styles.eyebrow}>Agentic Garden Intake</p>
            <h1>Design brief discovery</h1>
          </div>
          <div className={styles.progress}>
            <div className={styles["progress-track"]}>
              <div
                className={styles["progress-indicator"]}
                style={{ width: `${progress * 100}%` }}
              />
            </div>
            <span>{Math.round(progress * 100)}% mapped</span>
          </div>
        </header>
        {currentQuestion && draft ? (
          <div className={styles["question-card"]}>
            <div className={styles["question-meta"]}>
              <span className={styles.tag}>
                {currentQuestion.tags.map((tag) => `#${tag}`).join(" ")}
              </span>
              {currentQuestion.helper && (
                <p className={styles.helper}>{currentQuestion.helper}</p>
              )}
            </div>
            <h2>{currentQuestion.prompt}</h2>
            <div className={styles["question-body"]}>{renderQuestionForm()}</div>
            <footer className={styles["question-footer"]}>
              <button
                type="button"
                className={styles["submit-button"]}
                disabled={!isDraftValid(draft)}
                onClick={handleSubmit}
              >
                Record insight
              </button>
              <div className={styles["agent-hint"]}>
                <p className={styles.eyebrow}>Agent rationale</p>
                <ul>
                  {decision.reasons.map((reason) => (
                    <li key={reason}>{reason}</li>
                  ))}
                </ul>
              </div>
            </footer>
          </div>
        ) : (
          <div className={styles["completion-card"]}>
            <h2>Discovery pass complete</h2>
            <p>
              The agent has captured enough signal for a strong garden concept.
              Review the narrative and highlight any gaps before moving to the
              concept sketch stage.
            </p>
          </div>
        )}
      </section>
      <aside className={`${styles.panel} ${styles["panel-secondary"]}`}>
        <section className={styles["summary-card"]}>
          <p className={styles.eyebrow}>Working narrative</p>
          <h2>{narrative.headline}</h2>
          <p>{narrative.narrative}</p>
          {narrative.plantingIdeas.length > 0 && (
            <div className={styles["summary-section"]}>
              <h3>Planting direction</h3>
              <ul>
                {narrative.plantingIdeas.map((idea) => (
                  <li key={idea}>{idea}</li>
                ))}
              </ul>
            </div>
          )}
          {narrative.spatialMoves.length > 0 && (
            <div className={styles["summary-section"]}>
              <h3>Spatial moves</h3>
              <ul>
                {narrative.spatialMoves.map((move) => (
                  <li key={move}>{move}</li>
                ))}
              </ul>
            </div>
          )}
          {narrative.careNotes.length > 0 && (
            <div className={styles["summary-section"]}>
              <h3>Care & delivery notes</h3>
              <ul>
                {narrative.careNotes.map((note) => (
                  <li key={note}>{note}</li>
                ))}
              </ul>
            </div>
          )}
          {narrative.openQuestions.length > 0 && !isComplete && (
            <div className={styles["summary-section"]}>
              <h3>Still curious about</h3>
              <ul>
                {narrative.openQuestions.map((question) => (
                  <li key={question}>{question}</li>
                ))}
              </ul>
            </div>
          )}
        </section>
        <section className={styles["history-list"]}>
          <div className={styles["history-header"]}>
            <p className={styles.eyebrow}>Captured insights</p>
            <span>{history.length} recorded</span>
          </div>
          {history.length === 0 ? (
            <p className={styles["history-placeholder"]}>
              As you log answers, the agent keeps a rolling brief here.
            </p>
          ) : (
            history.map((item) => renderHistoryItem(item))
          )}
        </section>
      </aside>
    </div>
  );
}
