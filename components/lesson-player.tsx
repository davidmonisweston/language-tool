"use client";

import { useRouter } from "next/navigation";
import React, { ChangeEvent, FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { convertToWav16kMono } from "@/lib/client/audio";
import { recallTarget } from "@/lib/display";
import { ConversationPlayer } from "@/components/conversation-player";
import { DEFAULT_LANGUAGE_ID, Exercise, FeedbackEvent, FSRSGrade, getStepRatingConfig, GRADE_COLORS, InstructCard, LanguageItem, Lesson, LessonSession, matchesTerm, PronunciationResult } from "@/lib/types";
import { VOICE_DEFAULTS } from "@/lib/voice-defaults";

// Voice constants resolved once for the lesson's language. The lesson player
// is currently single-language; when widening LanguageId, derive the active
// language from the loaded lesson and pick the correct profile.
const VOICE_PROFILE = VOICE_DEFAULTS[DEFAULT_LANGUAGE_ID];
import { TermChips } from "@/components/term-chips";
import { RepairSequence } from "@/components/repair-sequence";
import type { DetectedIssue } from "@/lib/diagnostics/types";

function gradeButtonStyle(grade: FSRSGrade, active: boolean): React.CSSProperties {
  const color = GRADE_COLORS[grade];
  return active
    ? { background: color, borderColor: color, color: "#fff" }
    : { background: `${color}18`, borderColor: `${color}70` };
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
  const intro = lesson.unitIntro;
  if (!intro) return null;

  const sections = [
    { label: "Revises", items: intro.revises },
    { label: "Practises", items: intro.practices },
    { label: "Introduces", items: intro.introduces },
  ].filter((section) => section.items.length > 0);

  return (
    <div className="unit-intro">
      <div className="unit-intro-main">
        <p className="section-title">Unit preview</p>
        <h2>What this unit is doing</h2>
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
          <span>Builds from</span>
          <p>{intro.connection}</p>
        </div>
        <div>
          <span>Prepares for</span>
          <p>{intro.preparesFor}</p>
        </div>
      </div>
      {(intro.languageNote || intro.supportTerms?.length) ? (
        <div className="unit-language-support">
          {intro.languageNote ? (
            <div>
              <span>Task language</span>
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
        <div className="stack">
          {from && <div className="small"><strong>Van:</strong> {from}</div>}
          {to && <div className="small"><strong>Aan:</strong> {to}</div>}
          {subject && <div className="small"><strong>Onderwerp:</strong> {subject}</div>}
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
        <span className="small muted">Card {cardIndex + 1} of {cards.length}</span>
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
        <p style={{ margin: 0, lineHeight: 1.6 }}>{card.body}</p>
        {card.exampleText ? (
          <p style={{ margin: 0, fontStyle: "italic", color: "var(--ink-2)", borderLeft: "3px solid var(--border)", paddingLeft: 12 }}>
            {card.exampleText}
          </p>
        ) : null}
        {card.pronunciationNote ? (
          <div style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 6, padding: "6px 10px" }}>
            <span className="small muted">Pronunciation: </span>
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
                {speaking === "male" ? "▶ Playing…" : "🔊 Male voice"}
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
                {speaking === "female" ? "▶ Playing…" : "🔊 Female voice"}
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
              {speaking === "dialogue" ? "▶ Playing…" : "🔊 Play conversation"}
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
          {busy ? "Loading…" : isLast ? "Done" : "Next →"}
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
  const [open, setOpen] = React.useState(false);
  return (
    <div className="card" style={{ padding: 16, boxShadow: "none", background: "var(--panel-strong)" }}>
      <div className="row wrap" style={{ gap: 8 }}>
        <button type="button" className="button secondary" onClick={() => setOpen((v) => !v)}>
          {open ? "Hide passage" : "Review passage"}
        </button>
        {canSpeak ? (
          <button type="button" className="button secondary" onClick={onSpeak} disabled={isSpeaking || busy}>
            {isSpeaking ? "Playing..." : "Play audio"}
          </button>
        ) : null}
      </div>
      {open ? <div style={{ marginTop: 12 }}><PassageBlock exercise={exercise} /></div> : null}
    </div>
  );
}


const INLINE_TOKEN = /(\*\*[^*]+\*\*|\*[^*]+\*|~~[^~]+~~|\+\+[^+]+\+\+)/g;

function renderInline(text: string): React.ReactNode[] {
  return text.split(INLINE_TOKEN).map((chunk, i) => {
    if (chunk.startsWith("**") && chunk.endsWith("**")) return <strong key={i}>{chunk.slice(2, -2)}</strong>;
    if (chunk.startsWith("*") && chunk.endsWith("*")) return <em key={i}>{chunk.slice(1, -1)}</em>;
    if (chunk.startsWith("~~") && chunk.endsWith("~~")) return <span key={i} style={{ textDecoration: "underline wavy #FC8181" }}>{chunk.slice(2, -2)}</span>;
    if (chunk.startsWith("++") && chunk.endsWith("++")) return <span key={i} style={{ textDecoration: "underline #48BB78", fontWeight: 500 }}>{chunk.slice(2, -2)}</span>;
    return chunk.replace(/\n/g, " ");
  });
}

function renderMarkdown(text: string): React.ReactNode {
  return text.split(/\n{2,}/).map((para, pi) => (
    <p key={pi} style={{ margin: pi === 0 ? 0 : "0.5em 0 0" }}>{renderInline(para)}</p>
  ));
}


export function LessonPlayer({ lesson, session, exercises, languageItems }: Props) {
  const router = useRouter();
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
  const [repairHasRetried, setRepairHasRetried] = useState(false);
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
        throw new Error(errorData?.error ?? "Could not jump to that step.");
      }
      setFeedback(null);
      setFeedbackAnswer("");
      setFeedbackQuestion("");
      setReviewingPrevious(false);
      router.refresh();
    } catch (error) {
      setClientError(error instanceof Error ? error.message : "Could not jump to that step.");
    } finally {
      setBusy(false);
    }
  }
  const clozeTemplate = useMemo(() => {
    const quoted = currentExercise.prompt.match(/['"]([^'"]*_{2,}[^'"]*)['"]/);
    const template = quoted?.[1] ?? (currentExercise.prompt.includes("___") ? currentExercise.prompt : "");
    return template ? template.split(/_{2,}/g) : [];
  }, [currentExercise.prompt]);
  const isClozeExercise = clozeTemplate.length > 1 && (currentExercise.interactionMode ?? "read_write") === "read_write";
  const isTapSoundMatch = currentExercise.interactionMode === "tap_sound_match" && !!currentExercise.displayTokens?.length;
  const isMatching = currentExercise.interactionMode === "matching" && !!currentExercise.matchingPairs?.length;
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
    // Clear feedback at the step boundary too. Without this, feedback from the
    // previous step survives in-app navigation, so TermChips receives
    // inputText=undefined (via `feedback ? undefined : inputText`) and the
    // required-word pills stop highlighting live until the next submit. A full
    // page refresh masked the bug because feedback starts null on mount.
    setFeedback(null);
    setFeedbackAnswer("");
    setFeedbackQuestion("");
    setTranscriptVisible(false);
    cancelPromptPlayback();
    setPronunciationResult(null);
    setPronunciationError(null);
    setAudioTranscript(null);
    setDiagnosticFocus([]);
    setRepairHasRetried(false);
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
      setClientError("Prompt audio is unavailable.");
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
          ? "Microphone access is not available in this browser. Try Chrome, Edge, or Safari on a desktop."
          : "Microphone access requires HTTPS or localhost. Open this page on http://localhost or via an HTTPS URL.",
      );
      clearAudioState();
      return;
    }
    try {
      clearAudioState();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      // iOS Safari only supports audio/mp4; webm is Chrome/Firefox only
      const preferredTypes = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4;codecs=mp4a.40.2", "audio/mp4"];
      const mimeType = preferredTypes.find(t => MediaRecorder.isTypeSupported(t)) ?? "";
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
        setAudioSourceLabel(`Recording ready (${Math.round(blob.size / 1024)}kb, ${blobType})`);
        stopMediaTracks();
      };
      // timeslice ensures ondataavailable fires regularly (important on iOS)
      mediaRecorder.start(100);
      setIsRecording(true);
      setClientError("");
    } catch {
      setClientError("Microphone access was blocked or unavailable in this browser.");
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
        setClientError("Match every item before submitting.");
        return;
      }
    } else if (isTapSoundMatch) {
      if (!selectedTokens.length) {
        setClientError("Tap at least one word before submitting.");
        return;
      }
    } else if (answerMode === "audio" && currentExercise.interactionMode === "speak_response") {
      if (!audioBlobRef.current) {
        setClientError("Record or attach audio before submitting.");
        return;
      }
    } else if (!finalInputText.trim()) {
      setClientError("Enter a written answer before submitting.");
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
            setClientError("Could not process audio. Try recording again.");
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
                setClientError(`${data.learnerMessage ?? "Speech processing isn't enabled."} Switch to a written answer, or skip this exercise.`);
              } else {
                setClientError(data?.learnerMessage ?? "Could not transcribe audio. Try the written answer instead.");
              }
              setBusy(false);
              return;
            }
            finalInputText = data?.transcript?.trim() ?? "";
          } catch {
            setClientError("Could not transcribe audio. Try the written answer instead.");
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
        throw new Error(errorData?.error ?? "The lesson server could not grade that answer.");
      }
      const data = await response.json();
      setFeedback(data.feedback);
      setFeedbackAnswer("");
      setFeedbackQuestion("");
      setUserGrade(data.feedback?.retryRequested ? 1 : 3);
      setPronunciationResult(data.pronunciationResult ?? null);
      setPronunciationError(data.pronunciationError ?? null);
      setLastSubmittedInput(finalInputText);
      setAudioTranscript(answerMode === "audio" ? finalInputText : null);
      setDiagnosticFocus(Array.isArray(data.diagnosticFocus) ? data.diagnosticFocus : []);
      setRepairHasRetried(false);
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      setClientError(message === "Failed to fetch"
        ? "Could not reach the lesson server. Check that the dev server is still running."
        : message || "The lesson server could not grade that answer.");
    } finally {
      setBusy(false);
    }
  }

  async function handleAdvance() {
    setBusy(true);
    setClientError("");
    try {
      const response = await fetch(`/api/lessons/${session.id}/advance`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ grade: userGrade ?? 3 }),
      });
      if (!response.ok) {
        throw new Error("The lesson server could not move to the next step.");
      }
      const data = await response.json();
      if (data.completed) {
        const dest = data.bandAdvanced
          ? (`/dashboard?band=${encodeURIComponent(data.bandAdvanced)}` as Parameters<typeof router.push>[0])
          : ("/dashboard" as Parameters<typeof router.push>[0]);
        router.push(dest);
        return;
      }
      setPreviousFeedback(feedback);
      setPreviousInput(lastSubmittedInput || inputText);
      setFeedback(null);
      setFeedbackAnswer("");
      setFeedbackQuestion("");
      setReviewingPrevious(false);
      router.refresh();
    } catch (error) {
      setClientError(error instanceof Error ? error.message : "The lesson server could not move to the next step.");
    } finally {
      setBusy(false);
    }
  }

  function handleRetry() {
    setFeedback(null);
    setFeedbackAnswer("");
    setFeedbackQuestion("");
    setInputText("");
    setPartValues([]);
    setClozeValues([]);
    setSelectedTokens([]);
    setAudioTranscript(null);
    clearAudioState();
    setClientError("");
    setDiagnosticFocus([]);
    setRepairHasRetried(false);
  }

  function handleRepairRetry() {
    setRepairHasRetried(true);
    handleRetry();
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
        throw new Error(data.error ?? "Could not explain that feedback.");
      }
      setFeedbackAnswer(data.answer);
    } catch (error) {
      setClientError(error instanceof Error ? error.message : "Could not explain that feedback.");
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
      setClientError("Could not play the sound cue. Check your network.");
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
      ? "Tap every word that contains the sound. Tap again to deselect."
      : `Tap every ${currentExercise.soundCueLabel ?? "target item"}. Tap again to deselect.`;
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
              {soundCuePlaying ? "Playing…" : "Play sound"}
            </button>
          )}
          <span className="muted small">{instruction}</span>
        </div>
        <div className="row wrap" role="group" aria-label="Words to choose from">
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
      setClientError("Could not play that audio. Check your network.");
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
          Tap one on the left, then one on the right to pair them. Tap a paired item to break the pair.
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
                  {isAudio ? (isPlaying ? "♪ Playing…" : "▶ Play sound") : pair.leftText}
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
        <p className="muted small">{matchingPairs.length} / {pairs.length} paired</p>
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
        <div className="cloze-form" aria-label="Fill in the form">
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
      <div className="cloze-card" aria-label="Fill in the blanks">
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
                aria-label={`Blank ${index + 1}`}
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

  function renderAnnotatedFeedback(feedbackEvent: FeedbackEvent) {
    const ann = feedbackEvent.annotatedAnswer;
    if (!ann) return null;
    const hasIssues = ann.spans.some((s) => s.status === "issue");
    if (!hasIssues) return null;

    const correctedSpans = ann.spans.map((s) =>
      s.status === "issue" && s.suggestion ? { ...s, _corrected: true } : s
    );

    const originalAriaLabel = ann.spans
      .map((s) => s.status === "issue" ? `${s.text} (error${s.suggestion ? `, correction: ${s.suggestion}` : ""})` : s.text)
      .join("");
    const correctedAriaLabel = correctedSpans
      .map((s) => ("_corrected" in s && s._corrected) ? `${s.suggestion} (corrected)` : s.text)
      .join("");

    return (
      <div className="inline-feedback" role="region" aria-label="Answer with corrections">
        <p className="small muted" style={{ margin: "0 0 4px" }}>Your answer</p>
        <p className="annotated-line" aria-label={originalAriaLabel}>
          {ann.spans.map((span, i) =>
            span.status === "issue" ? (
              <span key={i} className="annotated-issue" aria-hidden="true">{span.text}</span>
            ) : (
              <span key={i} aria-hidden="true">{span.text}</span>
            )
          )}
        </p>
        <p className="small muted" style={{ margin: "10px 0 4px" }}>Corrected</p>
        <p className="annotated-line" aria-label={correctedAriaLabel}>
          {correctedSpans.map((span, i) =>
            ("_corrected" in span && span._corrected) ? (
              <span key={i} className="annotated-correction" aria-hidden="true">{span.suggestion}</span>
            ) : (
              <span key={i} aria-hidden="true">{span.text}</span>
            )
          )}
        </p>
      </div>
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
            <strong style={{ fontSize: "0.9rem" }}>Pronunciation feedback</strong>
            <span className="pill muted" style={{ fontSize: "0.75rem" }}>Azure Speech</span>
          </div>
          {result.transcript ? (
            <p className="small muted" style={{ margin: 0 }}>Azure heard: <em>{result.transcript}</em></p>
          ) : null}
          <div className="row wrap" style={{ gap: 12 }}>
            <span className="small">Accuracy: <strong style={{ color: scoreColor(scores.accuracy) }}>{scores.accuracy}</strong>/100</span>
            {scores.fluency ? <span className="small">Fluency: <strong style={{ color: scoreColor(scores.fluency) }}>{scores.fluency}</strong>/100</span> : null}
            {scores.completeness ? <span className="small">Completeness: <strong style={{ color: scoreColor(scores.completeness) }}>{scores.completeness}</strong>/100</span> : null}
            {scores.pronunciation ? <span className="small">Overall: <strong style={{ color: scoreColor(scores.pronunciation) }}>{scores.pronunciation}</strong>/100</span> : null}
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
                          title="Play your attempt"
                          onClick={() => playRecordingSlice(w.offset!, w.duration!)}
                          style={{ background: "none", border: "1px solid var(--border)", borderRadius: 4, padding: "1px 6px", fontSize: "0.8rem", cursor: "pointer", lineHeight: 1.4 }}
                        >
                          ▶ me
                        </button>
                      ) : null}
                      <button
                        type="button"
                        title="Hear the correct pronunciation"
                        onClick={() => speakWordTts(w.word)}
                        style={{ background: "none", border: "1px solid var(--border)", borderRadius: 4, padding: "1px 6px", fontSize: "0.8rem", cursor: "pointer", lineHeight: 1.4 }}
                      >
                        🔊 model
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
            {session.isReview ? <span className="pill" style={{ background: "var(--warn)", color: "#7c4a00", marginLeft: 6 }}>Review</span> : null}
            <h1 style={{ marginTop: 12 }}>{lesson.title}</h1>
            <p>{lesson.chapterLabel}{session.isReview ? " · Spaced review" : ""}</p>
          </div>
          <div className="step-dots" aria-label={`Step ${stepLabel}`}>
            {exercises.map((ex, i) => {
              const isActive = i === session.currentStepIndex;
              const isReachable = i <= maxReachedIndex && !isActive;
              const cls = `step-dot${i < session.currentStepIndex ? " done" : isActive ? " active" : ""}`;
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
                  aria-label={`Go to step ${i + 1}: ${ex.stepType.replace(/_/g, " ")}`}
                  title={`Step ${i + 1}: ${ex.stepType.replace(/_/g, " ")}`}
                  style={{ cursor: "pointer", padding: 0, border: "none" }}
                />
              );
            })}
          </div>
        </div>
        {previousFeedback && session.currentStepIndex > 0 ? (
          <div style={{ marginTop: 8 }}>
            <button type="button" className="button secondary" onClick={() => setReviewingPrevious((v) => !v)}>
              {reviewingPrevious ? "Hide previous step" : "Review previous step"}
            </button>
          </div>
        ) : null}
        {reviewingPrevious && previousFeedback ? (
          <div className="card" style={{ padding: 16, boxShadow: "none", background: "var(--panel-strong)", marginTop: 8 }}>
            <div className="stack">
              <strong>Previous step</strong>
              {previousInput ? <p className="small">Your answer: <em>{previousInput}</em></p> : null}
              <p className="small" style={{ whiteSpace: "pre-wrap" }}>{previousFeedback.hint}</p>
              {previousFeedback.correctionNote ? <p className="small" style={{ whiteSpace: "pre-wrap" }}>{previousFeedback.correctionNote}</p> : null}
              <p className="muted small" style={{ whiteSpace: "pre-wrap" }}>{previousFeedback.explanation}</p>
            </div>
          </div>
        ) : null}
        <UnitIntroCard lesson={lesson} />
      </section>

      <section className="card stack" data-step={currentExercise.stepType}>
        <div className="row wrap">
          <h2 style={{ textTransform: "capitalize" }}>
            {({
              comprehension_task: "Reading check",
              focus_on_form: "Form focus",
              controlled_practice: "Practice",
              retrieval: "Recall",
              instruct: "Learn",
            } as Record<string, string>)[currentExercise.stepType] ?? currentExercise.stepType.replace(/_/g, " ")}
          </h2>
          {currentExercise.interactionMode === "listen_type" ? <span className="pill">Listen and type</span> : null}
          {currentExercise.interactionMode === "speak_response" ? <span className="pill">Speak or write</span> : null}
        </div>
        <p>{currentExercise.prompt}</p>
        {currentExercise.stepType === "feedback" && previousProductionExercise ? (
          <div className="card" style={{ padding: 16, boxShadow: "none", background: "var(--panel-strong)" }}>
            <div className="stack">
              <strong>Original task</strong>
              <p className="muted small">{previousProductionExercise.prompt}</p>
              {previousFeedback ? (
                <>
                  <p className="small">{previousFeedback.hint}</p>
                  {previousFeedback.correctionNote ? <p className="small">{previousFeedback.correctionNote}</p> : null}
                  <p className="muted small">Model: {previousFeedback.modelAnswer}</p>
                </>
              ) : (
                <>
                  {previousProductionExercise.hint ? <p className="small">{previousProductionExercise.hint}</p> : null}
                  <p className="muted small">Model: {previousProductionExercise.expectedOutputs[0]}</p>
                </>
              )}
            </div>
          </div>
        ) : null}
        {currentExercise.audioUrl ? (
          <audio controls preload="none">
            <source src={currentExercise.audioUrl} />
            Your browser does not support audio playback.
          </audio>
        ) : null}
        {canSpeakExercise(currentExercise) ? (
          <div className="row wrap">
            <button type="button" className="button secondary" onClick={() => handleSpeakPrompt(currentExercise)} disabled={isPromptSpeaking || busy}>
              {isPromptSpeaking ? "Playing..." : currentExercise.interactionMode === "listen_type" ? "Play prompt audio" : "Play conversation audio"}
            </button>
            {currentExercise.interactionMode === "listen_type" && feedback ? (
              <button type="button" className="button secondary" onClick={() => setTranscriptVisible((current) => !current)}>
                {transcriptVisible ? "Hide transcript" : "Reveal transcript"}
              </button>
            ) : null}
          </div>
        ) : null}
        {currentExercise.interactionMode === "listen_type" ? (
          <p className="muted small">Type exactly what you hear.</p>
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
                <strong>Reference exchange</strong>
                {canSpeakExercise(previousInputExercise) ? (
                  <button
                    type="button"
                    className="button secondary"
                    onClick={() => handleSpeakPrompt(previousInputExercise)}
                    disabled={isPromptSpeaking || busy}
                  >
                    {isPromptSpeaking ? "Playing..." : "Replay audio"}
                  </button>
                ) : null}
              </div>
              <p className="muted small">Use the previous text to answer this noticing question.</p>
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
        {currentExercise.stepType === "focus_on_form" && !isMatching ? (
          <div className="card" style={{ padding: 12, boxShadow: "none", background: "var(--accent-soft)" }}>
            <p className="small"><strong>Focus on form:</strong> Look back at the target construction from this lesson before answering.</p>
          </div>
        ) : null}
        {(currentExercise.stepType === "focus_on_form" || currentExercise.stepType === "controlled_practice") && previousInputExercise?.passageText && currentExercise.interactionMode !== "listen_type" && !isMatching ? (
          <div className="card" style={{ padding: 16, boxShadow: "none", background: "var(--panel-strong)" }}>
            <div className="stack">
              <strong>Source text</strong>
              <p className="muted small">Use this text to answer the task.</p>
              <PassageBlock exercise={previousInputExercise} />
            </div>
          </div>
        ) : null}
        {currentExercise.stepType === "controlled_practice" && currentExercise.interactionMode !== "listen_type" ? (
          <div className="card" style={{ padding: 12, boxShadow: "none", background: "var(--panel-strong)" }}>
            <p className="small"><strong>Controlled practice:</strong> Use the target form accurately. Aim for a complete, correct sentence.</p>
          </div>
        ) : null}
        {currentExercise.stepType === "reflection" ? (
          <div className="card" style={{ padding: 12, boxShadow: "none", background: "var(--panel-strong)" }}>
            <p className="small"><strong>Reflection:</strong> Think about what you practised today. Any answer counts — this is for your own awareness.</p>
          </div>
        ) : null}
        {currentExercise.interactionMode === "listen_type" && currentExercise.transcript && transcriptVisible ? <p className="muted small">Transcript: {currentExercise.transcript}</p> : null}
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
            onFeedback={(f) => { setFeedback(f); }}
            onSkip={handleAdvance}
          />
        ) : null}
        <form className="stack" onSubmit={handleAttempt} style={currentExercise.stepType === "conversation" || currentExercise.stepType === "instruct" ? { display: "none" } : undefined}>
          {currentExercise.interactionMode === "speak_response" ? (
            <div className="row wrap" role="tablist" aria-label="Answer mode">
              <button type="button" className={`button${answerMode === "text" ? "" : " secondary"}`} onClick={() => setAnswerMode("text")} aria-pressed={answerMode === "text"}>
                Written answer
              </button>
              <button type="button" className={`button${answerMode === "audio" ? "" : " secondary"}`} onClick={() => setAnswerMode("audio")} aria-pressed={answerMode === "audio"}>
                Spoken answer
              </button>
            </div>
          ) : null}
          {isMatching ? (
            renderMatching()
          ) : isTapSoundMatch ? (
            renderTapSoundMatch()
          ) : isClozeExercise ? (
            <div className="field">
              <span className="field-label">Fill the blank{clozeTemplate.length > 2 ? "s" : ""}</span>
              {renderClozeInput()}
            </div>
          ) : currentExercise.interactionMode !== "speak_response" || answerMode === "text" ? (
            <>
            {currentExercise.requiredTerms?.length ? (
              <div style={{ marginBottom: "0.5rem" }}>
                <TermChips
                  terms={currentExercise.requiredTerms}
                  inputText={feedback ? undefined : inputText}
                  confirmedTerms={feedback?.confirmedTerms}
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
                Your answer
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
              <div className="row wrap">
                <button type="button" className="button" onClick={handleStartRecording} disabled={isRecording || busy}>
                  {isRecording ? "Recording..." : "Record"}
                </button>
                <button type="button" className="button secondary" onClick={handleStopRecording} disabled={!isRecording || busy}>
                  Stop
                </button>
                <button type="button" className="button secondary" onClick={clearAudioState} disabled={busy}>
                  Clear audio
                </button>
              </div>
              <label className="field">
                Or upload audio
                <input type="file" accept="audio/*" onChange={handleAudioChange} />
              </label>
              {isPronunciationExercise
                ? <p className="muted small">Your recording will be sent to Azure for pronunciation scoring. Word-level accuracy will appear with your feedback.</p>
                : <p className="muted small">Your recording will be transcribed by OpenAI and submitted as text.</p>
              }
              {audioSourceLabel ? <p className="small">Audio ready: {audioSourceLabel}</p> : null}
              {audioPreviewUrl ? (
                <audio controls preload="metadata" src={audioPreviewUrl} />
              ) : null}
            </div>
          )}
          {clientError ? <p className="small" style={{ color: "var(--danger)" }}>{clientError}</p> : null}
          {audioConsentBlocked ? (
            <button type="button" className="button secondary sm" onClick={handleAdvance} disabled={busy} style={{ alignSelf: "flex-start" }}>
              Skip this exercise →
            </button>
          ) : null}
          <button className="button" type="submit" disabled={busy}>
            {busy ? (answerMode === "audio" ? (isPronunciationExercise ? "Sending to Azure…" : "Transcribing…") : "Checking…") : "Submit answer"}
          </button>
        </form>
      </section>

      {feedback && currentExercise.stepType === "conversation" ? (
        <section ref={feedbackRef} className="card feedback">
          <div className="row wrap">
            <button className="button" onClick={handleAdvance} disabled={busy}>
              Continue
            </button>
          </div>
        </section>
      ) : feedback ? (
        <section ref={feedbackRef} className={`card feedback${feedback.retryRequested ? " error" : ""}`}>
          <h3>{isCleanSuccess(feedback) ? "✓ Correct" : "Feedback"}</h3>
          {feedback.gradingSource && currentExercise.stepType !== "feedback" && !isCleanSuccess(feedback) ? <p className="small muted">Graded by: {feedback.gradingSource === "anthropic" ? "Anthropic" : "Rule-based fallback"}</p> : null}
          {!isCleanSuccess(feedback) ? <p style={{ whiteSpace: "pre-wrap" }}>{feedback.hint}</p> : null}
          {audioTranscript ? (
            <div className="card" style={{ padding: "10px 14px", boxShadow: "none", background: "var(--panel-strong)", border: "1px solid var(--border)", marginBottom: 4 }}>
              <p className="small muted" style={{ marginBottom: 4 }}>Transcription</p>
              <p style={{ margin: 0 }}>{audioTranscript}</p>
            </div>
          ) : null}
          {renderAnnotatedFeedback(feedback)}
          {pronunciationResult ? renderPronunciationFeedback(pronunciationResult) : null}
          {!pronunciationResult && pronunciationError ? (
            <div className="card" style={{ padding: 12, boxShadow: "none", background: "var(--panel-strong)", border: "1px solid var(--border)" }}>
              <div className="row between">
                <strong style={{ fontSize: "0.9rem" }}>Pronunciation feedback</strong>
                <span className="pill muted" style={{ fontSize: "0.75rem" }}>Azure Speech</span>
              </div>
              <p className="small" style={{ color: "var(--danger)", margin: "8px 0 0" }}>Unavailable — {pronunciationError}</p>
            </div>
          ) : null}
          {currentExercise.stepType !== "feedback" && !isCleanSuccess(feedback) ? <p className="small muted">Model: {feedback.modelAnswer}</p> : null}
          {feedback.correctionNote && !feedback.annotatedAnswer ? <p className="small" style={{ whiteSpace: "pre-wrap" }}>{feedback.correctionNote}</p> : null}
          {feedback.explanation ? <p className="small" style={{ whiteSpace: "pre-wrap" }}>{feedback.explanation.replace(/\\n/g, "\n")}</p> : null}
          {diagnosticFocus.length > 0 && (currentExercise.stepType === "production" || currentExercise.stepType === "transfer") ? (
            <div style={{ marginTop: 8 }}>
              <RepairSequence
                issues={diagnosticFocus}
                onRetry={handleRepairRetry}
                onRevealModel={handleAdvance}
                naturalModel={feedback.modelAnswer}
                hasRetried={repairHasRetried}
              />
            </div>
          ) : null}
          <div className="feedback-help stack">
            {feedback.retryRequested ? (
              <div className="row wrap">
                <button type="button" className="button secondary" onClick={() => handleExplainFeedback("Explain why this was marked wrong.")} disabled={feedbackHelpBusy}>
                  {feedbackHelpBusy ? "Explaining..." : "Explain this"}
                </button>
              </div>
            ) : null}
            <form
              className="row wrap"
              onSubmit={(event) => {
                event.preventDefault();
                void handleExplainFeedback();
              }}
            >
              <input
                value={feedbackQuestion}
                onChange={(event) => setFeedbackQuestion(event.target.value)}
                placeholder="Ask a follow-up question"
                style={{ flex: 1, minWidth: 220, padding: "12px 14px", borderRadius: 14, border: "1px solid var(--border)" }}
              />
              <button type="submit" className="button secondary" disabled={feedbackHelpBusy || !feedbackQuestion.trim()}>
                Ask
              </button>
            </form>
            {feedbackAnswer ? <div className="small feedback-answer">{renderMarkdown(feedbackAnswer)}</div> : null}
          </div>
          {!feedback.retryRequested && !isTapSoundMatch && !isMatching && currentExercise.stepType !== "feedback" && currentExercise.stepType !== "reflection" ? (
            <div className="rating-row">
              {(() => {
                const ratingConfig = getStepRatingConfig(currentExercise.stepType);
                let questionNode: React.ReactNode;
                if (ratingConfig.mode === "recall") {
                  const target = recallTarget(currentExercise.targetItemIds, languageItems);
                  questionNode = <>How well did you recall {target ? <strong>{target}</strong> : "it"}?</>;
                } else {
                  questionNode = ratingConfig.questionTemplate;
                }
                return <span className="muted small">{questionNode}</span>;
              })()}
              <div className="row wrap" style={{ gap: "0.5rem", marginTop: "0.25rem" }}>
                {getStepRatingConfig(currentExercise.stepType).buttons.map(({ grade, label, tip }) => (
                  <button
                    key={grade}
                    className={`button small${userGrade === grade ? " active" : " secondary"}`}
                    style={gradeButtonStyle(grade, userGrade === grade)}
                    onClick={() => setUserGrade(grade as FSRSGrade)}
                    title={tip}
                    disabled={busy}
                  >
                    {label}{userGrade === grade ? " ✓" : ""}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
          <div className="row wrap">
            {feedback.retryRequested ? (
              <>
                <button className="button" onClick={handleRetry} disabled={busy}>
                  Try again
                </button>
                <button className="button secondary" onClick={handleAdvance} disabled={busy}>
                  Skip and continue
                </button>
              </>
            ) : (
              <button
                className={`button ${currentExercise.stepType === "reflection" ? "success" : currentExercise.stepType === "transfer" ? "" : "secondary"}`}
                onClick={handleAdvance}
                disabled={busy}
              >
                {currentExercise.stepType === "reflection" ? "Complete lesson" : "Continue"}
              </button>
            )}
          </div>
        </section>
      ) : null}
    </div>
  );
}
