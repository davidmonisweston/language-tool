"use client";

import { useRouter } from "next/navigation";
import { revisionGuidance } from "@/lib/revision-guidance";
import { useTranslations } from "next-intl";
import Link from "next/link";
import React, { ChangeEvent, FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { convertToWav16kMono } from "@/lib/client/audio";
import { addedLetters, recallTarget } from "@/lib/display";
import { ConversationPlayer } from "@/components/conversation-player";
import { renderInline, renderMarkdown } from "@/components/rich-text";
import { extractClozeTemplate } from "@/lib/markdown";
import { DEFAULT_LANGUAGE_ID, SELF_RATING_STEP_TYPES, Exercise, FeedbackEvent, FSRSGrade, getStepRatingConfig, InstructCard, LanguageItem, Lesson, LessonSession, PronunciationResult } from "@/lib/types";
import { VOICE_DEFAULTS } from "@/lib/voice-defaults";

// Step-dot state modifier classes. Kept at module scope so these CSS class
// fragments aren't seen as hardcoded UI text by the i18n lint — they are not
// user-facing copy.
const STEP_DOT_MODIFIER = { done: " done", active: " active", base: "" } as const;

// Voice constants resolved once for the lesson's language. The lesson player
// is currently single-language; when widening LanguageId, derive the active
// language from the loaded lesson and pick the correct profile.
const VOICE_PROFILE = VOICE_DEFAULTS[DEFAULT_LANGUAGE_ID];
import { TermChips } from "@/components/term-chips";
import { buildFeedbackCard } from "@/lib/feedback-card";
import type { DetectedIssue } from "@/lib/diagnostics/types";

function CorrectedWord({ original, suggestion }: { original: string; suggestion: string }) {
  const added = new Set(addedLetters(original, suggestion));
  return (
    <ins lang="nl">
      {added.size === 0 ? suggestion : Array.from(suggestion).map((letter, i) =>
        added.has(i) ? <mark key={i}>{letter}</mark> : letter
      )}
    </ins>
  );
}

type SpeakableLine = {
  speaker: string;
  text: string;
  voice?: "female" | "male" | "child" | "neutral";
};

interface Props {
  lesson: Lesson;
  session: LessonSession;
  exercises: Exercise[];
  languageItems: LanguageItem[];
}

function UnitIntroCard({ lesson }: { lesson: Lesson }) {
  const t = useTranslations("lesson");
  const intro = lesson.unitIntro;
  if (!intro) return null;

  const sections = [
    { label: t("unitPreview.revises"), items: intro.revises },
    { label: t("unitPreview.practises"), items: intro.practices },
    { label: t("unitPreview.introduces"), items: intro.introduces },
  ].filter((section) => section.items.length > 0);

  return (
    <div className="unit-intro">
      <div className="unit-intro-main">
        <p className="section-title">{t("unitPreview.pill")}</p>
        <h2>{t("unitPreview.heading")}</h2>
        <p>{intro.overview}</p>
      </div>
      <div className="unit-intro-grid">
        {sections.map((section) => (
          <div key={section.label} className="unit-intro-panel">
            <strong>{section.label}</strong>
            <ul>
              {section.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="unit-intro-path">
        <div>
          <span>{t("unitPreview.buildsFrom")}</span>
          <p>{intro.connection}</p>
        </div>
        <div>
          <span>{t("unitPreview.preparesFor")}</span>
          <p>{intro.preparesFor}</p>
        </div>
      </div>
      {(intro.languageNote || intro.supportTerms?.length) ? (
        <div className="unit-language-support">
          {intro.languageNote ? (
            <div>
              <span>{t("unitPreview.taskLanguage")}</span>
              <p>{intro.languageNote}</p>
            </div>
          ) : null}
          {intro.supportTerms?.length ? (
            <dl>
              {intro.supportTerms.map((item) => (
                <React.Fragment key={item.term}>
                  <dt>{item.term}</dt>
                  <dd>{item.meaning}</dd>
                </React.Fragment>
              ))}
            </dl>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function PassageBlock({ exercise }: { exercise: Exercise }) {
  const { passageType, passageText, passageMeta } = exercise;
  if (!passageText) return null;

  const cardStyle: React.CSSProperties = {
    background: "var(--panel-strong)",
    boxShadow: "none",
    padding: 16,
    borderRadius: "var(--radius)",
    border: "1px solid var(--border)",
    marginBottom: 0,
  };

  if (passageType === "email") {
    const { from, to, subject } = passageMeta ?? {};
    return (
      <div style={cardStyle}>
        {/* eslint-disable i18next/no-literal-string -- Dutch email-header labels are
            part of the rendered learning content (a Dutch email), not UI chrome, so
            they stay in the target language regardless of the interface locale. */}
        <div className="stack">
          {from && <div className="small"><strong>Van:</strong> {from}</div>}
          {to && <div className="small"><strong>Aan:</strong> {to}</div>}
          {subject && <div className="small"><strong>Onderwerp:</strong> {subject}</div>}
          {/* eslint-enable i18next/no-literal-string */}
          {(from || to || subject) ? <hr style={{ borderColor: "var(--border)", margin: "4px 0" }} /> : null}
          <p style={{ whiteSpace: "pre-wrap", margin: 0 }}>{passageText}</p>
        </div>
      </div>
    );
  }

  if (passageType === "chat") {
    const lines = passageText.split("\n").filter(line => line.trim());
    const speakers: string[] = [];
    lines.forEach(line => {
      const idx = line.indexOf(": ");
      if (idx > -1) {
        const sp = line.slice(0, idx);
        if (!speakers.includes(sp)) speakers.push(sp);
      }
    });
    return (
      <div className="stack" style={{ gap: 8 }}>
        {lines.map((line, i) => {
          const idx = line.indexOf(": ");
          const speaker = idx > -1 ? line.slice(0, idx) : "";
          const text = idx > -1 ? line.slice(idx + 2) : line;
          const isRight = speakers.indexOf(speaker) === 1;
          return (
            <div key={i} style={{ display: "flex", justifyContent: isRight ? "flex-end" : "flex-start" }}>
              <div style={{
                maxWidth: "78%",
                background: isRight ? "var(--accent-soft)" : "var(--panel-strong)",
                border: "1px solid var(--border)",
                borderRadius: isRight ? "18px 18px 4px 18px" : "18px 18px 18px 4px",
                padding: "8px 12px",
              }}>
                {speaker ? <div className="small muted" style={{ fontWeight: 600, marginBottom: 2 }}>{speaker}</div> : null}
                <p style={{ margin: 0 }}>{text}</p>
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  if (passageType === "sign") {
    return (
      <div style={{
        border: "3px solid var(--ink)",
        borderRadius: 8,
        padding: "16px 20px",
        textAlign: "center",
        fontWeight: 600,
        whiteSpace: "pre-wrap",
        letterSpacing: "0.01em",
      }}>
        {passageText}
      </div>
    );
  }

  if (passageType === "social_post") {
    const author = passageMeta?.author;
    return (
      <div style={cardStyle}>
        <div className="stack">
          {author ? <div className="small" style={{ fontWeight: 600 }}>{author}</div> : null}
          <p style={{ whiteSpace: "pre-wrap", margin: 0 }}>{passageText}</p>
        </div>
      </div>
    );
  }

  // article, dialogue, menu, default
  const title = passageMeta?.title;
  return (
    <div style={cardStyle}>
      <div className="stack">
        {title ? <strong>{title}</strong> : null}
        <p style={{ whiteSpace: "pre-wrap", margin: 0 }}>{passageText}</p>
      </div>
    </div>
  );
}

function InstructCarousel({
  cards,
  cardIndex,
  onNext,
  onDone,
  busy,
}: {
  cards: InstructCard[];
  cardIndex: number;
  onNext: () => void;
  onDone: () => void;
  busy: boolean;
}) {
  const t = useTranslations("lesson");
  const [speaking, setSpeaking] = React.useState<"male" | "female" | "dialogue" | null>(null);

  const card = cards[cardIndex];
  const isLast = cardIndex >= cards.length - 1;

  async function speakTts(text: string, voice: string) {
    setSpeaking(voice === VOICE_PROFILE.male ? "male" : "female");
    try {
      const params = new URLSearchParams({ text, voice });
      const res = await fetch(`/api/tts?${params}`);
      if (!res.ok) return;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      await new Promise<void>((resolve) => {
        const audio = new Audio(url);
        const cleanup = () => { URL.revokeObjectURL(url); resolve(); };
        audio.onended = cleanup;
        audio.onerror = cleanup;
        audio.play().catch(cleanup);
      });
    } finally {
      setSpeaking(null);
    }
  }

  async function speakDialogue(lines: NonNullable<InstructCard["dialogueLines"]>) {
    setSpeaking("dialogue");
    try {
      for (const line of lines) {
        const voice = line.voice === "male" ? VOICE_PROFILE.male : VOICE_PROFILE.female;
        const params = new URLSearchParams({ text: line.text, voice });
        const res = await fetch(`/api/tts?${params}`);
        if (!res.ok) continue;
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        await new Promise<void>((resolve) => {
          const audio = new Audio(url);
          const cleanup = () => { URL.revokeObjectURL(url); resolve(); };
          audio.onended = cleanup;
          audio.onerror = cleanup;
          audio.play().catch(cleanup);
        });
      }
    } finally {
      setSpeaking(null);
    }
  }

  // Reset speaking state when card changes
  React.useEffect(() => { setSpeaking(null); }, [cardIndex]);

  if (!card) return null;

  return (
    <div className="stack">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span className="small muted">{t("instruct.cardCounter", { n: cardIndex + 1, m: cards.length })}</span>
        <div style={{ display: "flex", gap: 4 }}>
          {cards.map((_, i) => (
            <span key={i} style={{
              width: 8, height: 8, borderRadius: "50%",
              background: i === cardIndex ? "var(--primary)" : i < cardIndex ? "var(--success)" : "var(--border)",
              display: "inline-block",
            }} />
          ))}
        </div>
      </div>

      <div className="card stack" style={{ boxShadow: "none", background: "var(--panel-strong)", padding: "20px 24px", gap: 12 }}>
        {card.title ? (
          <div style={{ fontSize: "1.4rem", fontWeight: 700, color: "var(--primary)" }}>{card.title}</div>
        ) : null}
        <p style={{ margin: 0, lineHeight: 1.6 }}>{renderInline(card.body)}</p>
        {card.exampleText ? (
          <p style={{ margin: 0, fontStyle: "italic", color: "var(--ink-2)", borderLeft: "3px solid var(--border)", paddingLeft: 12 }}>
            {renderInline(card.exampleText)}
          </p>
        ) : null}
        {card.pronunciationNote ? (
          <div style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 6, padding: "6px 10px" }}>
            <span className="small muted">{t("instruct.pronunciationLabel")}</span>
            <span className="small" style={{ fontFamily: "monospace" }}>{card.pronunciationNote}</span>
          </div>
        ) : null}
        {(card.ttsTextMale || card.ttsTextFemale || card.audioUrlMale || card.audioUrlFemale) ? (
          <div className="row wrap" style={{ gap: 8 }}>
            {(card.ttsTextMale || card.audioUrlMale) ? (
              <button
                type="button"
                className="button secondary"
                disabled={speaking !== null}
                onClick={() => {
                  if (card.audioUrlMale) { new Audio(card.audioUrlMale).play(); return; }
                  if (card.ttsTextMale) speakTts(card.ttsTextMale, VOICE_PROFILE.male);
                }}
              >
                {speaking === "male" ? `▶ ${t("instruct.playing")}` : `🔊 ${t("instruct.maleVoice")}`}
              </button>
            ) : null}
            {(card.ttsTextFemale || card.audioUrlFemale) ? (
              <button
                type="button"
                className="button secondary"
                disabled={speaking !== null}
                onClick={() => {
                  if (card.audioUrlFemale) { new Audio(card.audioUrlFemale).play(); return; }
                  if (card.ttsTextFemale) speakTts(card.ttsTextFemale, VOICE_PROFILE.female);
                }}
              >
                {speaking === "female" ? `▶ ${t("instruct.playing")}` : `🔊 ${t("instruct.femaleVoice")}`}
              </button>
            ) : null}
          </div>
        ) : null}
        {card.dialogueLines?.length ? (
          <div className="stack" style={{ gap: 6 }}>
            {card.dialogueLines.map((line, i) => (
              <div key={i} style={{ display: "flex", gap: 8, alignItems: "baseline" }}>
                {line.speaker ? <strong style={{ minWidth: 72, flexShrink: 0, fontSize: "0.85rem" }}>{line.speaker}:</strong> : null}
                <span style={{ fontSize: "0.9rem" }}>{line.text}</span>
              </div>
            ))}
            <button
              type="button"
              className="button secondary"
              style={{ alignSelf: "flex-start" }}
              disabled={speaking !== null}
              onClick={() => speakDialogue(card.dialogueLines!)}
            >
              {speaking === "dialogue" ? `▶ ${t("instruct.playing")}` : `🔊 ${t("instruct.playConversation")}`}
            </button>
          </div>
        ) : null}
      </div>

      <div className="row" style={{ justifyContent: "flex-end" }}>
        <button
          type="button"
          className={`button${isLast ? " success" : ""}`}
          onClick={isLast ? onDone : onNext}
          disabled={busy || speaking !== null}
        >
          {busy ? t("instruct.loading") : isLast ? t("instruct.done") : t("instruct.next")}
        </button>
      </div>
    </div>
  );
}

function seededShuffle<T>(items: T[], seed: string): T[] {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    hash = (hash * 1103515245 + 12345) | 0;
    const j = Math.abs(hash) % (i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function ComprehensionPassageToggle({ exercise, onSpeak, isSpeaking, busy, canSpeak }: {
  exercise: Exercise;
  onSpeak: () => void;
  isSpeaking: boolean;
  busy: boolean;
  canSpeak: boolean;
}) {
  const t = useTranslations("lesson");
  const [open, setOpen] = React.useState(false);
  return (
    <div className="card" style={{ padding: 16, boxShadow: "none", background: "var(--panel-strong)" }}>
      <div className="row wrap" style={{ gap: 8 }}>
        <button type="button" className="button secondary" onClick={() => setOpen((v) => !v)}>
          {open ? t("comprehension.hidePassage") : t("comprehension.reviewPassage")}
        </button>
        {canSpeak ? (
          <button type="button" className="button secondary" onClick={onSpeak} disabled={isSpeaking || busy}>
            {isSpeaking ? t("comprehension.playingAudio") : t("comprehension.playAudio")}
          </button>
        ) : null}
      </div>
      {open ? <div style={{ marginTop: 12 }}><PassageBlock exercise={exercise} /></div> : null}
    </div>
  );
}


export function LessonPlayer({ lesson, session, exercises, languageItems }: Props) {
  const router = useRouter();
  const t = useTranslations("lesson");
  const currentExercise = exercises[session.currentStepIndex];
  const previousInputExercise =
    currentExercise.stepType === "noticing"
      || currentExercise.stepType === "comprehension_task"
      || currentExercise.stepType === "focus_on_form"
      || currentExercise.stepType === "controlled_practice"
      ? [...exercises.slice(0, session.currentStepIndex)].reverse().find((exercise) => exercise.stepType === "input")
      : null;
  const previousProductionExercise =
    currentExercise.stepType === "feedback"
      ? [...exercises.slice(0, session.currentStepIndex)].reverse().find((exercise) => exercise.stepType === "production")
      : null;
  const [feedback, setFeedback] = useState<FeedbackEvent | null>(null);
  const [diagnosticFocus, setDiagnosticFocus] = useState<DetectedIssue[]>([]);
  const [pronunciationResult, setPronunciationResult] = useState<PronunciationResult | null>(null);
  const [pronunciationError, setPronunciationError] = useState<string | null>(null);
  const [audioTranscript, setAudioTranscript] = useState<string | null>(null);
  const [lastSubmittedInput, setLastSubmittedInput] = useState("");
  const [feedbackQuestion, setFeedbackQuestion] = useState("");
  const [feedbackAnswer, setFeedbackAnswer] = useState("");
  const [feedbackHelpBusy, setFeedbackHelpBusy] = useState(false);
  const [reviewingPrevious, setReviewingPrevious] = useState(false);
  const [previousFeedback, setPreviousFeedback] = useState<FeedbackEvent | null>(null);
  const [previousInput, setPreviousInput] = useState<string>("");
  const feedbackRef = useRef<HTMLElement | null>(null);
  const advancingRef = useRef(false);
  const [busy, setBusy] = useState(false);
  const [answerMode, setAnswerMode] = useState<"text" | "audio">("text");
  const [inputText, setInputText] = useState("");
  const [partValues, setPartValues] = useState<string[]>([]);
  const [clozeValues, setClozeValues] = useState<string[]>([]);
  const [selectedTokens, setSelectedTokens] = useState<string[]>([]);
  const [soundCuePlaying, setSoundCuePlaying] = useState(false);
  const soundCueAudioRef = useRef<HTMLAudioElement | null>(null);
  const [matchingPairs, setMatchingPairs] = useState<Array<{ left: string; right: string }>>([]);
  const [pendingLeft, setPendingLeft] = useState<string | null>(null);
  const [pendingRight, setPendingRight] = useState<string | null>(null);
  const [matchingPlayingLeft, setMatchingPlayingLeft] = useState<string | null>(null);
  const matchingAudioRef = useRef<HTMLAudioElement | null>(null);
  const [audioPreviewUrl, setAudioPreviewUrl] = useState<string | null>(null);
  const [audioSourceLabel, setAudioSourceLabel] = useState("");
  const [isRecording, setIsRecording] = useState(false);
  const [clientError, setClientError] = useState<string>("");
  // Set when /api/transcribe returns 403 consent_required: the learner declined
  // (or revoked) speech-processing consent, so this speaking exercise can't run.
  // We flag it and offer a skip (they can also switch to a written answer).
  const [audioConsentBlocked, setAudioConsentBlocked] = useState(false);
  const [transcriptVisible, setTranscriptVisible] = useState(false);
  const [userGrade, setUserGrade] = useState<FSRSGrade | null>(null);
  const [isPromptSpeaking, setIsPromptSpeaking] = useState(false);
  const [instructCardIndex, setInstructCardIndex] = useState(0);
  const promptSequenceRef = useRef<SpeechSynthesisUtterance[]>([]);
  const azurePlaybackAbortRef = useRef<(() => void) | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioBlobRef = useRef<Blob | null>(null);
  const sliceAudioRef = useRef<HTMLAudioElement | null>(null);

  const stepLabel = useMemo(() => `${session.currentStepIndex + 1} / ${exercises.length}`, [session.currentStepIndex, exercises.length]);
  const maxReachedIndex = useMemo(() => {
    let max = session.currentStepIndex;
    exercises.forEach((ex, i) => {
      if (session.completedStepIds.includes(ex.id) && i > max) max = i;
    });
    return max;
  }, [session.currentStepIndex, session.completedStepIds, exercises]);

  async function handleJumpToStep(targetIndex: number) {
    if (targetIndex === session.currentStepIndex || targetIndex > maxReachedIndex || busy) return;
    setBusy(true);
    setClientError("");
    try {
      const response = await fetch(`/api/lessons/${session.id}/jump`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetIndex }),
      });
      if (!response.ok) {
        const errorData = await response.json().catch(() => null);
        throw new Error(errorData?.error ?? t("error.couldNotJumpToStep"));
      }
      setFeedback(null);
      setFeedbackAnswer("");
      setFeedbackQuestion("");
      setReviewingPrevious(false);
      router.refresh();
    } catch (error) {
      setClientError(error instanceof Error ? error.message : t("error.couldNotJumpToStep"));
    } finally {
      setBusy(false);
    }
  }
  const clozeTemplate = useMemo(
    () => extractClozeTemplate(currentExercise.prompt),
    [currentExercise.prompt],
  );
  const isClozeExercise = clozeTemplate.length > 1 && (currentExercise.interactionMode ?? "read_write") === "read_write";
  const isTapSoundMatch = currentExercise.interactionMode === "tap_sound_match" && !!currentExercise.displayTokens?.length;
  const isMatching = currentExercise.interactionMode === "matching" && !!currentExercise.matchingPairs?.length;
  const showRating = !!feedback && !feedback.retryRequested && !isTapSoundMatch && !isMatching
    && SELF_RATING_STEP_TYPES.has(currentExercise.stepType) && currentExercise.targetItemIds.length > 0;
  const shuffledRights = useMemo(() => {
    const rights = currentExercise.matchingPairs?.map((p) => p.rightText) ?? [];
    return seededShuffle(rights, currentExercise.id);
  }, [currentExercise.id, currentExercise.matchingPairs]);

  useEffect(() => {
    if (feedback) {
      feedbackRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [feedback]);

  useEffect(() => {
    setBusy(false);
    setInputText("");
    setAudioConsentBlocked(false);
    setUserGrade(null);
    setPartValues([]);
    setClozeValues([]);
    setAnswerMode("text");
    setAudioTranscript(null);
    setSelectedTokens([]);
    setMatchingPairs([]);
    setPendingLeft(null);
    setPendingRight(null);
    setMatchingPlayingLeft(null);
    if (soundCueAudioRef.current) {
      soundCueAudioRef.current.pause();
      soundCueAudioRef.current = null;
    }
    if (matchingAudioRef.current) {
      matchingAudioRef.current.pause();
      matchingAudioRef.current = null;
    }
    setSoundCuePlaying(false);
    clearAudioState();
    setClientError("");
    // Keep the previous exercise’s confirmed terms out of the new step.
    setFeedback(null);
    setFeedbackAnswer("");
    setFeedbackQuestion("");
    setTranscriptVisible(false);
    cancelPromptPlayback();
    setPronunciationResult(null);
    setPronunciationError(null);
    setAudioTranscript(null);
    setDiagnosticFocus([]);
    if (sliceAudioRef.current) {
      sliceAudioRef.current.pause();
      sliceAudioRef.current = null;
    }
    setInstructCardIndex(0);
  }, [currentExercise.id]);

  useEffect(() => {
    return () => {
      stopMediaTracks();
      cancelPromptPlayback();
      if (audioPreviewUrl) {
        URL.revokeObjectURL(audioPreviewUrl);
      }
    };
  }, [audioPreviewUrl]);

  function stopMediaTracks() {
    mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
    mediaStreamRef.current = null;
    mediaRecorderRef.current = null;
    setIsRecording(false);
  }

  function clearAudioState() {
    audioBlobRef.current = null;
    audioChunksRef.current = [];
    setAudioSourceLabel("");
    stopMediaTracks();
    setAudioPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
  }

  // Browser TTS voice picker. Falls back to a voice whose `lang` prefix
  // matches the lesson's language ID. When we widen LanguageId, pass the
  // actual lesson language through instead of relying on the default.
  function getLessonVoice(languagePrefix: string = DEFAULT_LANGUAGE_ID) {
    const voices = window.speechSynthesis?.getVoices() ?? [];
    return voices.find((voice) => voice.lang.toLowerCase().startsWith(languagePrefix)) ?? null;
  }


  function getSpeakableLines(exerciseToSpeak: Exercise): SpeakableLine[] {
    const explicitLines = exerciseToSpeak.dialogueLines?.filter((line) => line.text.trim().length > 0) ?? [];
    if (explicitLines.length) {
      return explicitLines;
    }

    if ((exerciseToSpeak.passageType === "chat" || exerciseToSpeak.passageType === "dialogue") && exerciseToSpeak.passageText) {
      return exerciseToSpeak.passageText
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => {
          const separatorIndex = line.indexOf(": ");
          return separatorIndex > -1
            ? { speaker: line.slice(0, separatorIndex), text: line.slice(separatorIndex + 2) }
            : { speaker: "", text: line };
        })
        .filter((line) => line.text.trim().length > 0);
    }

    const text = exerciseToSpeak.ttsText ?? exerciseToSpeak.transcript;
    return text ? [{ speaker: "", text }] : [];
  }

  function canSpeakExercise(exerciseToSpeak: Exercise) {
    return getSpeakableLines(exerciseToSpeak).length > 0;
  }

  function cancelPromptPlayback() {
    promptSequenceRef.current = [];
    window.speechSynthesis?.cancel();
    azurePlaybackAbortRef.current?.();
    azurePlaybackAbortRef.current = null;
    setIsPromptSpeaking(false);
  }

  function handleSpeakPrompt(exerciseOverride?: Exercise) {
    const exerciseToSpeak = exerciseOverride ?? currentExercise;
    const linesToSpeak = getSpeakableLines(exerciseToSpeak);
    if (!linesToSpeak.length) {
      setClientError(t("error.promptAudioUnavailable"));
      return;
    }
    cancelPromptPlayback();

    // Assign Azure neural voices per speaker (first = male, second = female).
    // Voices for the lesson's language come from VOICE_DEFAULTS — never inline.
    const AZURE_VOICES: Record<string, string> = {
      female: VOICE_PROFILE.female,
      male: VOICE_PROFILE.male,
      child: VOICE_PROFILE.female,
      neutral: VOICE_PROFILE.female,
    };
    const speakerOrder: string[] = [];
    const speakerVoiceMap = new Map<string, string>();
    for (const line of linesToSpeak) {
      const key = line.speaker || "__solo__";
      if (!speakerVoiceMap.has(key)) {
        if (line.voice && AZURE_VOICES[line.voice]) {
          speakerVoiceMap.set(key, AZURE_VOICES[line.voice]);
        } else {
          // Alternate: first speaker = male, second = female
          speakerVoiceMap.set(key, speakerOrder.length % 2 === 0 ? VOICE_PROFILE.male : VOICE_PROFILE.female);
        }
        speakerOrder.push(key);
      }
    }

    let aborted = false;
    azurePlaybackAbortRef.current = () => { aborted = true; };

    setIsPromptSpeaking(true);
    (async () => {
      // Fetch all audio blobs in parallel
      const blobs = await Promise.all(linesToSpeak.map(async (line) => {
        const voice = speakerVoiceMap.get(line.speaker || "__solo__") ?? VOICE_PROFILE.female;
        const params = new URLSearchParams({ text: line.text, voice });
        try {
          const res = await fetch(`/api/tts?${params}`);
          if (!res.ok) return null;
          return await res.blob();
        } catch {
          return null;
        }
      }));

      for (const blob of blobs) {
        if (aborted) break;
        if (!blob) continue;
        const url = URL.createObjectURL(blob);
        await new Promise<void>((resolve) => {
          const audio = new Audio(url);
          const cleanup = () => { URL.revokeObjectURL(url); resolve(); };
          audio.onended = cleanup;
          audio.onerror = cleanup;
          azurePlaybackAbortRef.current = () => { aborted = true; audio.pause(); cleanup(); };
          audio.play().catch(cleanup);
        });
      }
      if (!aborted) setIsPromptSpeaking(false);
      azurePlaybackAbortRef.current = null;
    })();
  }

  function handleAudioChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) { clearAudioState(); return; }
    clearAudioState();
    audioBlobRef.current = file;
    setAudioSourceLabel(file.name);
    setAudioPreviewUrl(URL.createObjectURL(file));
    setClientError("");
  }

  async function handleStartRecording() {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      const isSecure = typeof window !== "undefined" && window.isSecureContext;
      setClientError(
        isSecure
          ? t("error.microphoneNotAvailable")
          : t("error.microphoneRequiresHttps"),
      );
      clearAudioState();
      return;
    }
    try {
      clearAudioState();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      // iOS Safari only supports audio/mp4; webm is Chrome/Firefox only
      const preferredTypes = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4;codecs=mp4a.40.2", "audio/mp4"];
      const mimeType = preferredTypes.find(mime => MediaRecorder.isTypeSupported(mime)) ?? "";
      const mediaRecorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      audioChunksRef.current = [];
      mediaStreamRef.current = stream;
      mediaRecorderRef.current = mediaRecorder;
      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };
      mediaRecorder.onstop = () => {
        const blobType = mediaRecorder.mimeType || mimeType || "audio/mp4";
        const blob = new Blob(audioChunksRef.current, { type: blobType });
        audioBlobRef.current = blob;
        setAudioPreviewUrl(URL.createObjectURL(blob));
        setAudioSourceLabel(t("answer.recordingReady", { size: Math.round(blob.size / 1024), type: blobType }));
        stopMediaTracks();
      };
      // timeslice ensures ondataavailable fires regularly (important on iOS)
      mediaRecorder.start(100);
      setIsRecording(true);
      setClientError("");
    } catch {
      setClientError(t("error.microphoneBlocked"));
      clearAudioState();
    }
  }

  function handleStopRecording() {
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      recorder.stop();
    } else {
      stopMediaTracks();
    }
  }

  const isPronunciationExercise = !!currentExercise.pronunciationRef;

  async function handleAttempt(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    let finalInputText = isMatching
      ? [...matchingPairs]
          .sort((a, b) => a.left.localeCompare(b.left))
          .map((p) => `${p.left}>${p.right}`)
          .join(",")
      : isTapSoundMatch
      ? selectedTokens.join(",")
      : isClozeExercise
      ? clozeTemplate.map((part, index) => `${part}${clozeValues[index] ?? ""}`).join("").trim()
      : currentExercise.promptParts?.length
      ? partValues.join("\n")
      : inputText;

    if (isMatching) {
      const totalPairs = currentExercise.matchingPairs?.length ?? 0;
      if (matchingPairs.length < totalPairs) {
        setClientError(t("validation.matchAll"));
        return;
      }
    } else if (isTapSoundMatch) {
      if (!selectedTokens.length) {
        setClientError(t("validation.tapAtLeastOne"));
        return;
      }
    } else if (answerMode === "audio" && currentExercise.interactionMode === "speak_response") {
      if (!audioBlobRef.current) {
        setClientError(t("validation.recordOrAttach"));
        return;
      }
    } else if (!finalInputText.trim()) {
      setClientError(t("validation.enterWritten"));
      return;
    }

    setBusy(true);
    setClientError("");
    setAudioConsentBlocked(false);
    try {
      let wavBase64: string | null = null;
      if (answerMode === "audio" && audioBlobRef.current) {
        if (isPronunciationExercise) {
          try {
            wavBase64 = await convertToWav16kMono(audioBlobRef.current);
          } catch (convErr) {
            setClientError(t("error.couldNotProcessAudio"));
            setBusy(false);
            return;
          }
        } else {
          try {
            const fd = new FormData();
            fd.append("audio", audioBlobRef.current, "audio.webm");
            const res = await fetch("/api/transcribe", { method: "POST", body: fd });
            const data = await res.json().catch(() => null) as { transcript?: string; errorCode?: string; learnerMessage?: string } | null;
            if (!res.ok) {
              if (data?.errorCode === "consent_required") {
                // Speech consent withheld/revoked → flag clearly and offer a skip
                // (the Written-answer toggle is also available for this step).
                setAudioConsentBlocked(true);
                // data.learnerMessage is a server-provided dynamic string — kept as-is
                setClientError(data?.learnerMessage ?? t("error.couldNotTranscribe"));
              } else {
                setClientError(data?.learnerMessage ?? t("error.couldNotTranscribe"));
              }
              setBusy(false);
              return;
            }
            finalInputText = data?.transcript?.trim() ?? "";
          } catch {
            setClientError(t("error.couldNotTranscribe"));
            setBusy(false);
            return;
          }
        }
      }
      const response = await fetch(`/api/lessons/${session.id}/attempt`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          exerciseId: currentExercise.id,
          inputText: finalInputText,
          inputAudioUrl: null,
          audioBase64: wavBase64,
        })
      });
      if (!response.ok) {
        const errorData = await response.json().catch(() => null);
        throw new Error(errorData?.error ?? t("error.gradeFailedGeneric"));
      }
      const data = await response.json();
      setFeedback(data.feedback);
      setFeedbackAnswer("");
      setFeedbackQuestion("");
      setUserGrade(null);
      setPronunciationResult(data.pronunciationResult ?? null);
      setPronunciationError(data.pronunciationError ?? null);
      setLastSubmittedInput(finalInputText);
      setAudioTranscript(answerMode === "audio" ? finalInputText : null);
      setDiagnosticFocus(Array.isArray(data.diagnosticFocus) ? data.diagnosticFocus : []);
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      setClientError(message === "Failed to fetch"
        ? t("error.serverUnreachable")
        : message || t("error.gradeFailedGeneric"));
    } finally {
      setBusy(false);
    }
  }

  function handleAdvance() {
    return advance(feedback);
  }

  // Conversation steps grade inside ConversationPlayer; its Continue hands the
  // feedback over and advances in one click (it used to need a second Continue).
  function handleConversationContinue(stepFeedback: FeedbackEvent) {
    setFeedback(stepFeedback);
    return advance(stepFeedback);
  }

  async function advance(stepFeedback: FeedbackEvent | null) {
    if (advancingRef.current) return;
    advancingRef.current = true;
    setBusy(true);
    setClientError("");
    try {
      const response = await fetch(`/api/lessons/${session.id}/advance`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(showRating && userGrade !== null ? { grade: userGrade } : {}),
      });
      if (!response.ok) {
        throw new Error(t("error.advanceFailedGeneric"));
      }
      const data = await response.json();
      if (data.completed) {
        const dest = data.bandAdvanced
          ? (`/dashboard?band=${encodeURIComponent(data.bandAdvanced)}` as Parameters<typeof router.push>[0])
          : ("/dashboard" as Parameters<typeof router.push>[0]);
        router.push(dest);
        return;
      }
      setPreviousFeedback(stepFeedback);
      setPreviousInput(lastSubmittedInput || inputText);
      setFeedback(null);
      setFeedbackAnswer("");
      setFeedbackQuestion("");
      setReviewingPrevious(false);
      router.refresh();
    } catch (error) {
      setClientError(error instanceof Error ? error.message : t("error.advanceFailedGeneric"));
    } finally {
      advancingRef.current = false;
      setBusy(false);
    }
  }

  function handleRetry() {
    if (canEditAnswer) {
      feedbackRef.current?.parentElement?.querySelector<HTMLTextAreaElement>('textarea[name="inputText"]')?.focus();
    }
    setFeedback(null);
    setFeedbackAnswer("");
    setFeedbackQuestion("");
    if (!canEditAnswer) setInputText("");
    setPartValues([]);
    setClozeValues([]);
    setSelectedTokens([]);
    setAudioTranscript(null);
    clearAudioState();
    setClientError("");
    setDiagnosticFocus([]);
  }

  async function handleExplainFeedback(question?: string) {
    if (!feedback) return;
    setFeedbackHelpBusy(true);
    setClientError("");
    try {
      const response = await fetch("/api/feedback/explain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          exercise: currentExercise,
          learnerInput: lastSubmittedInput || inputText,
          feedback,
          question: question?.trim() || feedbackQuestion.trim() || "Explain this feedback."
        })
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error ?? t("error.couldNotExplain"));
      }
      setFeedbackAnswer(data.answer);
    } catch (error) {
      setClientError(error instanceof Error ? error.message : t("error.couldNotExplain"));
    } finally {
      setFeedbackHelpBusy(false);
    }
  }

  function handlePlaySoundCue() {
    const phoneme = currentExercise.soundCuePhonemeIpa;
    const word = currentExercise.soundCueWord;
    if (!phoneme && !word) return;
    if (soundCueAudioRef.current) {
      soundCueAudioRef.current.pause();
    }
    const query = phoneme
      ? `ph=${encodeURIComponent(phoneme)}`
      : `text=${encodeURIComponent(word!)}`;
    const audio = new Audio(`/api/tts?${query}`);
    soundCueAudioRef.current = audio;
    setSoundCuePlaying(true);
    audio.onended = () => setSoundCuePlaying(false);
    audio.onerror = () => {
      setSoundCuePlaying(false);
      setClientError(t("error.soundCueFailed"));
    };
    void audio.play().catch(() => {
      setSoundCuePlaying(false);
    });
  }

  function toggleToken(token: string) {
    setSelectedTokens((current) =>
      current.includes(token) ? current.filter((t) => t !== token) : [...current, token]
    );
  }

  function renderTapSoundMatch() {
    const tokens = currentExercise.displayTokens ?? [];
    const hasSoundCue = !!(currentExercise.soundCuePhonemeIpa || currentExercise.soundCueWord);
    const instruction = hasSoundCue
      ? t("tapSound.instruction")
      : t("tapSound.instructionCustom", { label: currentExercise.soundCueLabel ?? "target item" });
    return (
      <div className="stack">
        <div className="row wrap">
          {hasSoundCue && (
            <button
              type="button"
              className="button"
              onClick={handlePlaySoundCue}
              disabled={soundCuePlaying || busy}
            >
              {soundCuePlaying ? t("tapSound.playing") : t("tapSound.playSound")}
            </button>
          )}
          <span className="muted small">{instruction}</span>
        </div>
        <div className="row wrap" role="group" aria-label={t("matching.wordsAriaLabel")}>
          {tokens.map((token) => {
            const selected = selectedTokens.includes(token);
            return (
              <button
                key={token}
                type="button"
                onClick={() => toggleToken(token)}
                aria-pressed={selected}
                className={`pill${selected ? "" : " muted"}`}
                style={{
                  cursor: "pointer",
                  border: selected ? "2px solid var(--accent)" : "1px solid var(--border)",
                  background: selected ? "var(--accent-soft)" : "transparent",
                  fontWeight: selected ? 600 : 400,
                  fontSize: "1rem",
                  padding: "8px 14px",
                }}
              >
                {token}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  function playMatchingLeft(leftText: string, phonemeIpa?: string) {
    if (matchingAudioRef.current) {
      matchingAudioRef.current.pause();
    }
    const query = phonemeIpa
      ? `ph=${encodeURIComponent(phonemeIpa)}`
      : `text=${encodeURIComponent(leftText)}`;
    const audio = new Audio(`/api/tts?${query}`);
    matchingAudioRef.current = audio;
    setMatchingPlayingLeft(leftText);
    const clear = () => {
      setMatchingPlayingLeft((current) => (current === leftText ? null : current));
    };
    audio.onended = clear;
    audio.onerror = () => {
      clear();
      setClientError(t("error.matchingAudioFailed"));
    };
    void audio.play().catch(clear);
  }

  function handleMatchingLeftClick(leftText: string, phonemeIpa: string | undefined, isAudio: boolean) {
    const existingPair = matchingPairs.find((p) => p.left === leftText);
    if (existingPair) {
      setMatchingPairs((current) => current.filter((p) => p.left !== leftText));
      return;
    }
    if (isAudio) {
      playMatchingLeft(leftText, phonemeIpa);
    }
    if (pendingRight) {
      setMatchingPairs((current) => [...current, { left: leftText, right: pendingRight }]);
      setPendingLeft(null);
      setPendingRight(null);
      return;
    }
    setPendingLeft((current) => (current === leftText ? null : leftText));
  }

  function handleMatchingRightClick(rightText: string) {
    const existingPair = matchingPairs.find((p) => p.right === rightText);
    if (existingPair) {
      setMatchingPairs((current) => current.filter((p) => p.right !== rightText));
      return;
    }
    if (pendingLeft) {
      setMatchingPairs((current) => [...current, { left: pendingLeft, right: rightText }]);
      setPendingLeft(null);
      setPendingRight(null);
      return;
    }
    setPendingRight((current) => (current === rightText ? null : rightText));
  }

  function pairColorForLeft(leftText: string): string | null {
    const index = matchingPairs.findIndex((p) => p.left === leftText);
    if (index < 0) return null;
    const palette = ["#7dd3fc", "#fda4af", "#fcd34d", "#a7f3d0", "#c4b5fd"];
    return palette[index % palette.length];
  }

  function pairColorForRight(rightText: string): string | null {
    const index = matchingPairs.findIndex((p) => p.right === rightText);
    if (index < 0) return null;
    const palette = ["#7dd3fc", "#fda4af", "#fcd34d", "#a7f3d0", "#c4b5fd"];
    return palette[index % palette.length];
  }

  function renderMatching() {
    const pairs = currentExercise.matchingPairs ?? [];
    const subtype = currentExercise.matchingSubtype ?? "written_to_written";
    const isAudio = subtype === "written_to_audio";
    return (
      <div className="stack">
        <p className="muted small">
          {t("matching.instruction")}
        </p>
        <div className="row" style={{ gap: 16, alignItems: "flex-start" }}>
          <div className="stack" style={{ flex: 1, gap: 8 }}>
            {pairs.map((pair) => {
              const color = pairColorForLeft(pair.leftText);
              const isPending = pendingLeft === pair.leftText;
              const isPlaying = matchingPlayingLeft === pair.leftText;
              return (
                <button
                  key={pair.leftText}
                  type="button"
                  onClick={() => handleMatchingLeftClick(pair.leftText, pair.leftPhonemeIpa, isAudio)}
                  className="pill"
                  style={{
                    cursor: "pointer",
                    border: isPending ? "2px solid var(--accent)" : color ? `2px solid ${color}` : "1px solid var(--border)",
                    background: color ?? (isPending ? "var(--accent-soft)" : "transparent"),
                    padding: "10px 14px",
                    fontSize: "1rem",
                    textAlign: "left",
                  }}
                >
                  {isAudio ? (isPlaying ? t("matching.playing") : `▶ ${t("matching.playSound")}`) : pair.leftText}
                </button>
              );
            })}
          </div>
          <div className="stack" style={{ flex: 1, gap: 8 }}>
            {shuffledRights.map((rightText) => {
              const color = pairColorForRight(rightText);
              const isPending = pendingRight === rightText;
              return (
                <button
                  key={rightText}
                  type="button"
                  onClick={() => handleMatchingRightClick(rightText)}
                  className="pill"
                  style={{
                    cursor: "pointer",
                    border: isPending ? "2px solid var(--accent)" : color ? `2px solid ${color}` : "1px solid var(--border)",
                    background: color ?? (isPending ? "var(--accent-soft)" : "transparent"),
                    padding: "10px 14px",
                    fontSize: "1rem",
                    textAlign: "left",
                  }}
                >
                  {rightText}
                </button>
              );
            })}
          </div>
        </div>
        <p className="muted small">{t("matching.pairedCount", { done: matchingPairs.length, total: pairs.length })}</p>
      </div>
    );
  }

  function renderClozeInput() {
    if (!isClozeExercise) return null;

    // Detect form layout: each segment after the first (excluding the trailing empty one)
    // starts with a newline, indicating "Label: ___" rows rather than an inline sentence.
    const isFormLayout = clozeTemplate.length > 2 &&
      clozeTemplate.slice(1, -1).every((part) => part.startsWith("\n"));

    if (isFormLayout) {
      const firstPart = clozeTemplate[0];
      const lastNewline = firstPart.lastIndexOf("\n");
      const intro = lastNewline > -1 ? firstPart.slice(0, lastNewline).trim() : null;
      const firstLabel = (lastNewline > -1 ? firstPart.slice(lastNewline + 1) : firstPart).trim();
      const rows = [
        { label: firstLabel, index: 0 },
        ...clozeTemplate.slice(1, -1).map((part, i) => ({
          label: part.replace(/^\n/, "").trim(),
          index: i + 1,
        })),
      ];
      const makeInput = (index: number, label: string) => (
        <input
          key={`${currentExercise.id}-form-${index}`}
          className="cloze-input cloze-form-input"
          value={clozeValues[index] ?? ""}
          size={Math.max(8, (clozeValues[index] ?? "").length + 2)}
          onChange={(event) => {
            const next = [...clozeValues];
            next[index] = event.target.value;
            setClozeValues(next);
          }}
          aria-label={label}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
        />
      );
      return (
        <div className="cloze-form" aria-label={t("answer.formAriaLabel")}>
          {intro ? <p className="small muted" style={{ marginBottom: 8 }}>{intro}</p> : null}
          {rows.map(({ label, index }) => (
            <div key={`${currentExercise.id}-row-${index}`} className="cloze-form-row">
              <span className="cloze-form-label">{label}</span>
              {makeInput(index, label)}
            </div>
          ))}
        </div>
      );
    }

    return (
      <div className="cloze-card" aria-label={t("answer.blanksAriaLabel")}>
        {clozeTemplate.map((part, index) => (
          <React.Fragment key={`${currentExercise.id}-blank-${index}`}>
            <span>{part}</span>
            {index < clozeTemplate.length - 1 ? (
              <input
                className="cloze-input"
                value={clozeValues[index] ?? ""}
                size={Math.max(4, (clozeValues[index] ?? "").length + 2)}
                onChange={(event) => {
                  const next = [...clozeValues];
                  next[index] = event.target.value;
                  setClozeValues(next);
                }}
                aria-label={t("answer.blankLabel", { n: index + 1 })}
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
              />
            ) : null}
          </React.Fragment>
        ))}
      </div>
    );
  }

  // One card for every fix: the AI's corrections, with the mistake library's
  // rule name and repeat count where it recognises the same mistake.
  function renderFeedbackFixes(feedbackEvent: FeedbackEvent) {
    const edits = (feedbackEvent.annotatedAnswer?.spans ?? [])
      .filter((s) => s.status === "issue" && s.suggestion)
      .map((s) => ({ said: s.text, better: s.suggestion! }));
    const diagnosed = currentExercise.stepType === "production" || currentExercise.stepType === "transfer";
    const card = buildFeedbackCard({ retryRequested: feedbackEvent.retryRequested, edits, focus: diagnosed ? diagnosticFocus : [] });
    if (card.fixes.length === 0) return null;
    return (
      <>
        {!card.fixes[0].required && <p className="small muted" style={{ margin: 0 }}>{t("feedback.optionalFixes")}</p>}
        <ul className="feedback-edits" aria-label={t("feedback.answerWithCorrections")}>
          {card.fixes.map((fix, i) => (
            <li key={i} aria-label={fix.better ? t("feedback.correction", { from: fix.said, to: fix.better }) : undefined}>
              <del lang="nl">{fix.said}</del>
              {fix.better ? <><span aria-hidden="true"> → </span><CorrectedWord original={fix.said} suggestion={fix.better} /></> : null}
              {fix.rule || fix.tip || fix.seenBefore ? (
                <span className="feedback-rule small muted">
                  {[fix.rule, fix.tip].filter(Boolean).join(": ")}
                  {fix.seenBefore ? <> · {t("feedback.seenBefore", { count: fix.seenBefore })}</> : null}
                </span>
              ) : null}
            </li>
          ))}
        </ul>
        {card.moreCount > 0 && <p className="small muted" style={{ margin: 0 }}>{t("feedback.moreFixes", { count: card.moreCount })}</p>}
      </>
    );
  }

  function playRecordingSlice(offsetSecs: number, durationSecs: number) {
    if (!audioPreviewUrl) return;
    if (sliceAudioRef.current) {
      sliceAudioRef.current.pause();
    }
    const audio = new Audio(audioPreviewUrl);
    sliceAudioRef.current = audio;
    audio.currentTime = offsetSecs;
    void audio.play();
    setTimeout(() => {
      if (sliceAudioRef.current === audio) {
        audio.pause();
        sliceAudioRef.current = null;
      }
    }, durationSecs * 1000 + 80);
  }

  function speakWordTts(word: string) {
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(word);
    utterance.lang = VOICE_PROFILE.utteranceLang;
    const voice = getLessonVoice();
    if (voice) utterance.voice = voice;
    window.speechSynthesis.speak(utterance);
  }

  function renderPronunciationFeedback(result: PronunciationResult) {
    const { scores, words } = result;
    const bg = (n: number) => n >= 80 ? "#d1fae5" : n >= 60 ? "#fef3c7" : "#fee2e2";
    const fg = (n: number) => n >= 80 ? "#065f46" : n >= 60 ? "#92400e" : "#991b1b";
    const scoreColor = (n: number) => n >= 80 ? "var(--success)" : n >= 60 ? "var(--warn)" : "var(--danger)";
    return (
      <div className="card" style={{ padding: 16, boxShadow: "none", background: "var(--panel-strong)", border: "1px solid var(--border)" }}>
        <div className="stack" style={{ gap: 10 }}>
          <div className="row between">
            <strong style={{ fontSize: "0.9rem" }}>{t("feedback.pronunciationFeedback")}</strong>
            <span className="pill muted" style={{ fontSize: "0.75rem" }}>{t("feedback.azureSpeech")}</span>
          </div>
          {result.transcript ? (
            <p className="small muted" style={{ margin: 0 }}>{t("audio.azureHeard")}<em>{result.transcript}</em></p>
          ) : null}
          <div className="row wrap" style={{ gap: 12 }}>
            <span className="small">{t("feedback.accuracyLabel")}<strong style={{ color: scoreColor(scores.accuracy) }}>{scores.accuracy}</strong>/100</span>
            {scores.fluency ? <span className="small">{t("feedback.fluencyLabel")}<strong style={{ color: scoreColor(scores.fluency) }}>{scores.fluency}</strong>/100</span> : null}
            {scores.completeness ? <span className="small">{t("feedback.completenessLabel")}<strong style={{ color: scoreColor(scores.completeness) }}>{scores.completeness}</strong>/100</span> : null}
            {scores.pronunciation ? <span className="small">{t("feedback.overallLabel")}<strong style={{ color: scoreColor(scores.pronunciation) }}>{scores.pronunciation}</strong>/100</span> : null}
          </div>
          {words.length > 0 ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {words.map((w, i) => (
                <div key={`${w.word}-${i}`} style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <span style={{
                    padding: "3px 10px",
                    borderRadius: 6,
                    fontSize: "0.95rem",
                    fontWeight: 700,
                    background: bg(w.accuracy),
                    color: fg(w.accuracy),
                    minWidth: 32,
                    textAlign: "center",
                  }}>
                    {w.word}
                  </span>
                  <span className="small muted" style={{ minWidth: 36 }}>{w.accuracy}/100</span>
                  {w.syllables && w.syllables.length > 0 ? (
                    <span style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                      {w.syllables.map((s, j) => (
                        <span key={j} style={{
                          padding: "1px 6px",
                          borderRadius: 4,
                          fontSize: "0.78rem",
                          fontWeight: 600,
                          background: bg(s.accuracy),
                          color: fg(s.accuracy),
                        }}>
                          {s.text} {s.accuracy}
                        </span>
                      ))}
                    </span>
                  ) : null}
                  {w.accuracy < 100 ? (
                    <span style={{ display: "flex", gap: 4 }}>
                      {w.offset != null && w.duration != null && audioPreviewUrl ? (
                        <button
                          type="button"
                          title={t("audio.playYourAttempt")}
                          onClick={() => playRecordingSlice(w.offset!, w.duration!)}
                          style={{ background: "none", border: "1px solid var(--border)", borderRadius: 4, padding: "1px 6px", fontSize: "0.8rem", cursor: "pointer", lineHeight: 1.4 }}
                        >
                          ▶ {t("audio.playMineShort")}
                        </button>
                      ) : null}
                      <button
                        type="button"
                        title={t("audio.hearCorrectPronunciation")}
                        onClick={() => speakWordTts(w.word)}
                        style={{ background: "none", border: "1px solid var(--border)", borderRadius: 4, padding: "1px 6px", fontSize: "0.8rem", cursor: "pointer", lineHeight: 1.4 }}
                      >
                        🔊 {t("audio.playModelShort")}
                      </button>
                    </span>
                  ) : null}
                  {w.errorType && w.errorType !== "None" ? (
                    <span className="small" style={{ color: "var(--danger)" }}>{w.errorType.toLowerCase()}</span>
                  ) : null}
                </div>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    );
  }

  const freeResponse = currentExercise.stepType === "production" || currentExercise.stepType === "transfer";
  const canEditAnswer = freeResponse && answerMode === "text" && !isClozeExercise
    && !currentExercise.promptParts?.length && !isMatching && !isTapSoundMatch;
  const explanation = feedback && isCleanSuccess(feedback) && currentExercise.scoringMode === "exact"
    ? currentExercise.explanation ?? feedback.explanation
    : feedback?.explanation;

  function isCleanSuccess(feedbackEvent: FeedbackEvent) {
    return !feedbackEvent.retryRequested
      && !feedbackEvent.correctionNote
      && !feedbackEvent.annotatedAnswer
      && feedbackEvent.nextAction === "advance";
  }

  return (
    <div className="page">
      <section className="hero">
        <div className="row wrap">
          <div>
            <span className="pill">{lesson.cefrBand}</span>
            {session.isReview ? <span className="pill" style={{ background: "var(--warn)", color: "#7c4a00", marginLeft: 6 }}>{t("navigation.reviewPill")}</span> : null}
            <h1 style={{ marginTop: 12 }}>{lesson.title}</h1>
            <p>{lesson.chapterLabel}{session.isReview ? t("navigation.spaced") : ""}</p>
          </div>
          <div className="step-dots" aria-label={t("navigation.stepAriaLabel", { label: stepLabel })}>
            {exercises.map((ex, i) => {
              const isActive = i === session.currentStepIndex;
              const isReachable = i <= maxReachedIndex && !isActive;
              const cls = `step-dot${i < session.currentStepIndex ? STEP_DOT_MODIFIER.done : isActive ? STEP_DOT_MODIFIER.active : STEP_DOT_MODIFIER.base}`;
              if (!isReachable) {
                return <span key={ex.id} className={cls} />;
              }
              return (
                <button
                  key={ex.id}
                  type="button"
                  className={cls}
                  onClick={() => handleJumpToStep(i)}
                  disabled={busy}
                  aria-label={t("navigation.goToStep", { n: i + 1, type: ex.stepType.replace(/_/g, " ") })}
                  title={t("navigation.stepTitle", { n: i + 1, type: ex.stepType.replace(/_/g, " ") })}
                  style={{ cursor: "pointer", padding: 0, border: "none" }}
                />
              );
            })}
          </div>
        </div>
        {previousFeedback && session.currentStepIndex > 0 ? (
          <div style={{ marginTop: 8 }}>
            <button type="button" className="button secondary" onClick={() => setReviewingPrevious((v) => !v)}>
              {reviewingPrevious ? t("navigation.hidePrevious") : t("navigation.reviewPrevious")}
            </button>
          </div>
        ) : null}
        {reviewingPrevious && previousFeedback ? (
          <div className="card" style={{ padding: 16, boxShadow: "none", background: "var(--panel-strong)", marginTop: 8 }}>
            <div className="stack">
              <strong>{t("navigation.previousStep")}</strong>
              {previousInput ? <p className="small">{t("navigation.yourAnswerShort")}<em>{previousInput}</em></p> : null}
              <p className="small" style={{ whiteSpace: "pre-wrap" }}>{renderInline(previousFeedback.hint)}</p>
              {previousFeedback.correctionNote ? <p className="small" style={{ whiteSpace: "pre-wrap" }}>{renderInline(previousFeedback.correctionNote)}</p> : null}
              <p className="muted small" style={{ whiteSpace: "pre-wrap" }}>{renderInline(previousFeedback.explanation)}</p>
            </div>
          </div>
        ) : null}
        {session.currentStepIndex === 0 ? (
          <UnitIntroCard lesson={lesson} />
        ) : lesson.unitIntro ? (
          <details className="unit-intro-toggle">
            <summary className="muted small">{t("unitPreview.heading")}</summary>
            <UnitIntroCard lesson={lesson} />
          </details>
        ) : null}
      </section>

      <section className="card stack" data-step={currentExercise.stepType}>
        <div className="row wrap">
          <h2 style={{ textTransform: "capitalize" }}>
            {({
              comprehension_task: t("stepType.comprehension_task"),
              focus_on_form: t("stepType.focus_on_form"),
              controlled_practice: t("stepType.controlled_practice"),
              retrieval: t("stepType.retrieval"),
              instruct: t("stepType.instruct"),
            } as Record<string, string>)[currentExercise.stepType] ?? currentExercise.stepType.replace(/_/g, " ")}
          </h2>
          {currentExercise.interactionMode === "listen_type" ? <span className="pill">{t("interactionMode.listenAndType")}</span> : null}
          {currentExercise.interactionMode === "speak_response" ? <span className="pill">{t("interactionMode.speakOrWrite")}</span> : null}
        </div>
        {renderMarkdown(currentExercise.prompt)}
        {currentExercise.stepType === "feedback" && previousProductionExercise ? (
          <div className="card" style={{ padding: 16, boxShadow: "none", background: "var(--panel-strong)" }}>
            <div className="stack">
              <strong>{t("previousStep.originalTask")}</strong>
              <div className="muted small">{renderMarkdown(previousProductionExercise.prompt)}</div>
              {previousFeedback ? (
                <>
                  <p className="small">{renderInline(previousFeedback.hint)}</p>
                  {previousFeedback.correctionNote ? <p className="small">{renderInline(previousFeedback.correctionNote)}</p> : null}
                  {(() => {
                    const guidance = revisionGuidance(previousFeedback);
                    return (
                      <>
                        {guidance.corrections.length ? (
                          <ul className="small" lang="nl" style={{ margin: 0, paddingLeft: 18 }}>
                            {guidance.corrections.map((c) => (
                              <li key={c.said}>{t("previousStep.correction", { said: c.said, better: c.better })}</li>
                            ))}
                          </ul>
                        ) : null}
                        {guidance.model ? <p className="muted small">{t("feedback.model")}{guidance.model}</p> : null}
                      </>
                    );
                  })()}
                </>
              ) : (
                <>
                  {previousProductionExercise.hint ? <p className="small">{renderInline(previousProductionExercise.hint)}</p> : null}
                  <p className="muted small">{t("feedback.model")}{previousProductionExercise.exampleAnswer ?? previousProductionExercise.expectedOutputs[0]}</p>
                </>
              )}
            </div>
          </div>
        ) : null}
        {currentExercise.audioUrl ? (
          <audio controls preload="none">
            <source src={currentExercise.audioUrl} />
            {t("answer.audioFallback")}
          </audio>
        ) : null}
        {canSpeakExercise(currentExercise) ? (
          <div className="row wrap">
            <button type="button" className="button secondary" onClick={() => handleSpeakPrompt(currentExercise)} disabled={isPromptSpeaking || busy}>
              {isPromptSpeaking ? t("audio.playingPrompt") : currentExercise.interactionMode === "listen_type" ? t("audio.playPrompt") : t("audio.playConversationAudio")}
            </button>
            {currentExercise.interactionMode === "listen_type" && feedback ? (
              <button type="button" className="button secondary" onClick={() => setTranscriptVisible((current) => !current)}>
                {transcriptVisible ? t("audio.hideTranscript") : t("audio.revealTranscript")}
              </button>
            ) : null}
          </div>
        ) : null}
        {currentExercise.interactionMode === "listen_type" ? (
          <p className="muted small">{t("stepNote.listenType")}</p>
        ) : null}
        {currentExercise.stepType === "input" && currentExercise.passageText && currentExercise.interactionMode !== "listen_type" ? (
          <PassageBlock exercise={currentExercise} />
        ) : null}
        {currentExercise.stepType === "comprehension_task" && previousInputExercise ? (
          <ComprehensionPassageToggle exercise={previousInputExercise} onSpeak={() => handleSpeakPrompt(previousInputExercise)} isSpeaking={isPromptSpeaking} busy={busy} canSpeak={canSpeakExercise(previousInputExercise)} />
        ) : null}
        {currentExercise.stepType === "noticing" && previousInputExercise ? (
          <div className="card" style={{ padding: 16, boxShadow: "none", background: "var(--panel-strong)" }}>
            <div className="stack">
              <div className="row wrap">
                <strong>{t("noticing.referenceExchange")}</strong>
                {canSpeakExercise(previousInputExercise) ? (
                  <button
                    type="button"
                    className="button secondary"
                    onClick={() => handleSpeakPrompt(previousInputExercise)}
                    disabled={isPromptSpeaking || busy}
                  >
                    {isPromptSpeaking ? t("audio.playingPrompt") : t("noticing.replayAudio")}
                  </button>
                ) : null}
              </div>
              <p className="muted small">{t("noticing.useText")}</p>
              {previousInputExercise.passageText ? (
                <PassageBlock exercise={previousInputExercise} />
              ) : previousInputExercise.dialogueLines?.length ? (
                <div className="stack" style={{ gap: 6 }}>
                  {previousInputExercise.dialogueLines.map((line, i) => (
                    <p key={i} className="small" style={{ margin: 0 }}>
                      <strong>{line.speaker}:</strong> {line.text}
                    </p>
                  ))}
                </div>
              ) : previousInputExercise.transcript ? (
                <p className="muted small" style={{ margin: 0 }}>{previousInputExercise.transcript}</p>
              ) : null}
            </div>
          </div>
        ) : null}
        {currentExercise.stepType === "focus_on_form" && !isMatching && !isClozeExercise ? (
          <div className="card" style={{ padding: 12, boxShadow: "none", background: "var(--accent-soft)" }}>
            <p className="small"><strong>{t("stepNote.focusOnFormLabel")}:</strong> {t("stepNote.focusOnForm")}</p>
          </div>
        ) : null}
        {(currentExercise.stepType === "focus_on_form" || currentExercise.stepType === "controlled_practice") && previousInputExercise?.passageText && currentExercise.interactionMode !== "listen_type" && !isMatching ? (
          <div className="card" style={{ padding: 16, boxShadow: "none", background: "var(--panel-strong)" }}>
            <div className="stack">
              <strong>{t("stepNote.sourceText")}</strong>
              <p className="muted small">{t("stepNote.useThisText")}</p>
              <PassageBlock exercise={previousInputExercise} />
            </div>
          </div>
        ) : null}
        {currentExercise.stepType === "controlled_practice" && !isClozeExercise && currentExercise.interactionMode !== "listen_type" ? (
          <div className="card" style={{ padding: 12, boxShadow: "none", background: "var(--panel-strong)" }}>
            <p className="small"><strong>{t("stepNote.controlledPracticeLabel")}:</strong> {t("stepNote.controlledPractice")}</p>
          </div>
        ) : null}
        {currentExercise.stepType === "reflection" ? (
          <div className="card" style={{ padding: 12, boxShadow: "none", background: "var(--panel-strong)" }}>
            <p className="small"><strong>{t("stepNote.reflectionLabel")}:</strong> {t("stepNote.reflection")}</p>
          </div>
        ) : null}
        {currentExercise.interactionMode === "listen_type" && currentExercise.transcript && transcriptVisible ? <p className="muted small">{t("stepNote.transcript")}{currentExercise.transcript}</p> : null}
        {currentExercise.stepType === "instruct" ? (
          <InstructCarousel
            cards={currentExercise.instructCards ?? []}
            cardIndex={instructCardIndex}
            onNext={() => setInstructCardIndex((i) => i + 1)}
            onDone={handleAdvance}
            busy={busy}
          />
        ) : null}
        {currentExercise.stepType === "conversation" ? (
          <ConversationPlayer
            exercise={currentExercise}
            session={session}
            onFeedback={handleConversationContinue}
            onSkip={handleAdvance}
          />
        ) : null}
        <form className="stack" onSubmit={handleAttempt} style={currentExercise.stepType === "conversation" || currentExercise.stepType === "instruct" ? { display: "none" } : undefined}>
          {currentExercise.interactionMode === "speak_response" ? (
            <div className="row wrap" role="tablist" aria-label={t("answer.answerModeAriaLabel")}>
              <button type="button" className={`button${answerMode === "text" ? "" : " secondary"}`} onClick={() => setAnswerMode("text")} aria-pressed={answerMode === "text"}>
                {t("answer.writtenAnswer")}
              </button>
              <button type="button" className={`button${answerMode === "audio" ? "" : " secondary"}`} onClick={() => setAnswerMode("audio")} aria-pressed={answerMode === "audio"}>
                {t("answer.spokenAnswer")}
              </button>
            </div>
          ) : null}
          {isMatching ? (
            renderMatching()
          ) : isTapSoundMatch ? (
            renderTapSoundMatch()
          ) : isClozeExercise ? (
            <div className="field">
              <span className="field-label">{clozeTemplate.length > 2 ? t("answer.fillBlankPlural") : t("answer.fillBlankSingular")}</span>
              {renderClozeInput()}
            </div>
          ) : currentExercise.interactionMode !== "speak_response" || answerMode === "text" ? (
            <>
            {currentExercise.requiredTerms?.length ? (
              <div style={{ marginBottom: "0.5rem" }}>
                <TermChips
                  terms={currentExercise.requiredTerms}
                  inputText={inputText}
                  confirmedTerms={inputText.trim() === lastSubmittedInput ? feedback?.confirmedTerms : undefined}
                />
              </div>
            ) : null}
            {currentExercise.promptParts?.length ? (
              currentExercise.promptParts.map((part, i) => (
                <label key={i} className="field">
                  {part.label}
                  <textarea
                    rows={2}
                    required
                    value={partValues[i] ?? ""}
                    onChange={(e) => setPartValues((prev) => { const next = [...prev]; next[i] = e.target.value; return next; })}
                    placeholder={part.placeholder}
                    autoComplete="off"
                    autoCorrect="off"
                    spellCheck={false}
                    suppressHydrationWarning
                  />
                </label>
              ))
            ) : (
              <label className="field">
                {t("answer.yourAnswer")}
                <textarea
                  name="inputText"
                  rows={4}
                  required
                  value={inputText}
                  onChange={(event) => setInputText(event.target.value)}
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck={false}
                  suppressHydrationWarning
                />
              </label>
            )}
            </>
          ) : (
            <div className="stack">
              {currentExercise.requiredTerms?.length ? (
                <TermChips
                  terms={currentExercise.requiredTerms}
                  confirmedTerms={feedback?.confirmedTerms}
                  label={t("answer.spokenTermsLabel")}
                />
              ) : null}
              <div className="row wrap">
                <button type="button" className="button" onClick={handleStartRecording} disabled={isRecording || busy}>
                  {isRecording ? t("answer.recording") : t("answer.record")}
                </button>
                <button type="button" className="button secondary" onClick={handleStopRecording} disabled={!isRecording || busy}>
                  {t("answer.stop")}
                </button>
                <button type="button" className="button secondary" onClick={clearAudioState} disabled={busy}>
                  {t("answer.clearAudio")}
                </button>
              </div>
              <label className="field">
                {t("answer.orUploadAudio")}
                <input type="file" accept="audio/*" onChange={handleAudioChange} />
              </label>
              {isPronunciationExercise
                ? <p className="muted small">{t("answer.azurePronunciationNote")}</p>
                : <p className="muted small">{t("answer.openAiTranscribeNote")}</p>
              }
              {audioSourceLabel ? <p className="small">{t("answer.audioReady", { label: audioSourceLabel })}</p> : null}
              {audioPreviewUrl ? (
                <audio controls preload="metadata" src={audioPreviewUrl} />
              ) : null}
            </div>
          )}
          {clientError ? <p className="small" style={{ color: "var(--danger)" }}>{clientError}</p> : null}
          {audioConsentBlocked ? (
            <div className="row wrap">
              <Link className="button sm" href="/settings#speech-consent">
                {t("answer.openSpeechSettings")}
              </Link>
              <button type="button" className="button secondary sm" onClick={handleAdvance} disabled={busy}>
                {t("answer.skipExercise")}
              </button>
            </div>
          ) : null}
          <button className="button" type="submit" disabled={busy}>
            {busy ? (answerMode === "audio" ? (isPronunciationExercise ? t("answer.sendingToAzure") : t("answer.transcribing")) : t("answer.checking")) : t("answer.submit")}
          </button>
        </form>
      </section>

      {currentExercise.stepType === "conversation" ? (
        // The conversation card carries its own feedback and Continue. Only
        // surface a retry here if advancing failed (the answer form, where
        // clientError normally shows, is hidden on conversation steps).
        feedback && clientError ? (
        <section ref={feedbackRef} className="card feedback">
          <p className="small" style={{ color: "var(--danger)" }}>{clientError}</p>
          <div className="row wrap">
            <button className="button" onClick={handleAdvance} disabled={busy}>
              {t("navigation.continue")}
            </button>
          </div>
        </section>
        ) : null
      ) : feedback ? (
        <section ref={feedbackRef} className={`card feedback${feedback.retryRequested ? " error" : ""}`}>
          {!freeResponse && <h3 className={isCleanSuccess(feedback) && currentExercise.scoringMode !== "rubric" ? "feedback-correct" : undefined}>
            {isCleanSuccess(feedback) && currentExercise.scoringMode !== "rubric" ? t("feedback.correctHeading") : t("feedback.heading")}
          </h3>}
          {feedback.retryRequested && <p className="feedback-next">{renderInline(feedback.hint)}</p>}
          {audioTranscript ? (
            <div className="card" style={{ padding: "10px 14px", boxShadow: "none", background: "var(--panel-strong)", border: "1px solid var(--border)", marginBottom: 4 }}>
              <p className="small muted" style={{ marginBottom: 4 }}>{t("feedback.transcription")}</p>
              <p style={{ margin: 0 }}>{audioTranscript}</p>
            </div>
          ) : null}
          {renderFeedbackFixes(feedback)}
          {pronunciationResult ? renderPronunciationFeedback(pronunciationResult) : null}
          {!pronunciationResult && pronunciationError ? (
            <div className="card" style={{ padding: 12, boxShadow: "none", background: "var(--panel-strong)", border: "1px solid var(--border)" }}>
              <div className="row between">
                <strong style={{ fontSize: "0.9rem" }}>{t("feedback.pronunciationFeedback")}</strong>
                <span className="pill muted" style={{ fontSize: "0.75rem" }}>{t("feedback.azureSpeech")}</span>
              </div>
              <p className="small" style={{ color: "var(--danger)", margin: "8px 0 0" }}>{t("feedback.scorePronunciationUnavailable", { error: pronunciationError })}</p>
            </div>
          ) : null}
          {feedback.correctionNote && !feedback.annotatedAnswer ? <p className="small" style={{ whiteSpace: "pre-wrap" }}>{renderInline(feedback.correctionNote)}</p> : null}
          {explanation && (freeResponse && (feedback.retryRequested || explanation.length > 180) ? (
            <details className="feedback-detail">
              <summary>{t("feedback.showDetails")}</summary>
              {renderMarkdown(explanation)}
            </details>
          ) : <p>{renderInline(explanation.replace(/\\n/g, "\n"))}</p>)}
          {currentExercise.stepType !== "feedback" && !isCleanSuccess(feedback) && (currentExercise.exampleAnswer || currentExercise.expectedOutputs[0]) && (
            <details className="feedback-model">
              <summary>{t("feedback.showModel")}</summary>
              <p lang="nl">{currentExercise.exampleAnswer ?? feedback.modelAnswer}</p>
            </details>
          )}
          {showRating && !freeResponse ? (
            <div className="feedback-rating">
              {(() => {
                const ratingConfig = getStepRatingConfig(currentExercise.stepType);
                let questionNode: React.ReactNode;
                if (ratingConfig.mode === "recall") {
                  const target = !isClozeExercise && recallTarget(
                    currentExercise.targetItemIds,
                    languageItems,
                    [currentExercise.prompt, ...currentExercise.expectedOutputs, lastSubmittedInput || inputText].join(" \n "),
                  )?.replace(/[.!?]+$/, "");
                  questionNode = target
                    ? t.rich("recall.howWellRecalledKnown", { target, strong: (chunks) => <strong>{chunks}</strong> })
                    : t("recall.howWellRecalledUnknown");
                } else {
                  questionNode = ratingConfig.questionTemplate;
                }
                return <span className="feedback-question">{questionNode}</span>;
              })()}
              <div className="feedback-options">
                {getStepRatingConfig(currentExercise.stepType).buttons.map(({ grade, label, tip }) => (
                  <button
                    key={grade}
                    type="button"
                    aria-pressed={userGrade === grade}
                    onClick={() => setUserGrade(userGrade === grade ? null : grade as FSRSGrade)}
                    title={tip}
                    disabled={busy}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
          <div className="feedback-footer">
            <details className="feedback-help" key={currentExercise.id}
              onToggle={event => {
                const panel = event.currentTarget;
                if (panel.open) panel.querySelector("input")?.focus();
              }}
            >
              <summary>
                <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
                  <path d="M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-6 4V6a2 2 0 0 1 2-2Z" />
                </svg>
                {t("feedback.askQuestion")}
              </summary>
              <form className="feedback-composer" onSubmit={event => {
                event.preventDefault();
                if (!feedbackHelpBusy && feedbackQuestion.trim()) void handleExplainFeedback();
              }}>
                <input
                  aria-label={t("feedback.askQuestion")}
                  value={feedbackQuestion}
                  onChange={event => setFeedbackQuestion(event.target.value)}
                  placeholder={t("feedback.followUpPlaceholder")}
                  maxLength={500}
                />
                <button type="submit" disabled={feedbackHelpBusy || !feedbackQuestion.trim()}>
                  {t("feedback.ask")}
                </button>
              </form>
              {feedback.retryRequested && (
                <button type="button" className="feedback-link" onClick={() => handleExplainFeedback(t("feedback.explainWhy"))} disabled={feedbackHelpBusy}>
                  {t("feedback.explainThis")}
                </button>
              )}
              <div role="status">
                {feedbackHelpBusy ? t("feedback.explaining") : feedbackAnswer && (
                  <div className="feedback-answer">{renderMarkdown(feedbackAnswer)}</div>
                )}
              </div>
            </details>
            {showRating && freeResponse && (
              <select className="feedback-fluency"
                aria-label={t("feedback.rateFluency")}
                value={userGrade ?? ""}
                disabled={busy}
                onChange={event => setUserGrade(event.target.value ? Number(event.target.value) as FSRSGrade : null)}
              >
                <option value="">{t("feedback.rateFluency")}</option>
                {getStepRatingConfig(currentExercise.stepType).buttons.map(({ grade, label }) => (
                  <option key={grade} value={grade}>{label}</option>
                ))}
              </select>
            )}
            <div className="feedback-actions">
              {feedback.retryRequested ? (
                <>
                  <button className="feedback-link" onClick={handleAdvance} disabled={busy}>
                    {t("navigation.skipAndContinue")}
                  </button>
                  <button className="button" onClick={handleRetry} disabled={busy}>
                    {canEditAnswer ? t("feedback.editAnswer") : t("navigation.tryAgain")}
                  </button>
                </>
              ) : (
                <button className="button" onClick={handleAdvance} disabled={busy}>
                  {currentExercise.stepType === "reflection" ? t("navigation.completeLesson") : showRating && userGrade === null ? t("navigation.continueUnrated") : t("navigation.continue")}
                </button>
              )}
            </div>
          </div>
        </section>
      ) : null}
    </div>
  );
}
