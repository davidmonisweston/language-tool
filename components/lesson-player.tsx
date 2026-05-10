"use client";

import { useRouter } from "next/navigation";
import React, { ChangeEvent, FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { getWhisperTranscriber } from "@/lib/client/whisper";
import { Exercise, FeedbackEvent, Lesson, LessonSession } from "@/lib/types";

type SpeakableLine = {
  speaker: string;
  text: string;
  voice?: "female" | "male" | "child" | "neutral";
};

interface Props {
  lesson: Lesson;
  session: LessonSession;
  exercises: Exercise[];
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

export function LessonPlayer({ lesson, session, exercises }: Props) {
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
  const [clozeValues, setClozeValues] = useState<string[]>([]);
  const [audioPreviewUrl, setAudioPreviewUrl] = useState<string | null>(null);
  const [audioPayload, setAudioPayload] = useState<string | null>(null);
  const [audioSourceLabel, setAudioSourceLabel] = useState("");
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [recognizedText, setRecognizedText] = useState("");
  const [clientError, setClientError] = useState<string>("");
  const [transcriptVisible, setTranscriptVisible] = useState(false);
  const [isPromptSpeaking, setIsPromptSpeaking] = useState(false);
  const promptSequenceRef = useRef<SpeechSynthesisUtterance[]>([]);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  const stepLabel = useMemo(() => `${session.currentStepIndex + 1} / ${exercises.length}`, [session.currentStepIndex, exercises.length]);
  const clozeTemplate = useMemo(() => {
    const quoted = currentExercise.prompt.match(/['"]([^'"]*_{2,}[^'"]*)['"]/);
    const template = quoted?.[1] ?? (currentExercise.prompt.includes("___") ? currentExercise.prompt : "");
    return template ? template.split(/_{2,}/g) : [];
  }, [currentExercise.prompt]);
  const isClozeExercise = clozeTemplate.length > 1 && (currentExercise.interactionMode ?? "read_write") === "read_write";
  const localWhisperSupported = useMemo(() => {
    if (typeof navigator === "undefined") return false;
    const ua = navigator.userAgent;
    const isiOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    return !isiOS;
  }, []);

  useEffect(() => {
    if (feedback) {
      feedbackRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [feedback]);

  useEffect(() => {
    setBusy(false);
    setInputText("");
    setClozeValues([]);
    clearAudioState();
    setRecognizedText("");
    setClientError("");
    setFeedbackAnswer("");
    setFeedbackQuestion("");
    setTranscriptVisible(false);
    cancelPromptPlayback();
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
    stopMediaTracks();
    audioChunksRef.current = [];
    setAudioPayload(null);
    setAudioSourceLabel("");
    setRecognizedText("");
    setAudioPreviewUrl((current) => {
      if (current) {
        URL.revokeObjectURL(current);
      }
      return null;
    });
  }

  async function blobToDataUrl(blob: Blob) {
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result ?? ""));
      reader.onerror = () => reject(new Error("Could not read recorded audio."));
      reader.readAsDataURL(blob);
    });
  }

  function getDutchVoice() {
    const voices = window.speechSynthesis?.getVoices() ?? [];
    return voices.find((voice) => voice.lang.toLowerCase().startsWith("nl")) ?? null;
  }

  function getDutchVoices() {
    return (window.speechSynthesis?.getVoices() ?? []).filter((voice) => voice.lang.toLowerCase().startsWith("nl"));
  }

  function getVoiceByRole(
    voices: SpeechSynthesisVoice[],
    role: "female" | "male" | "child" | "neutral" | undefined,
    fallback: SpeechSynthesisVoice | null
  ) {
    const lower = (voice: SpeechSynthesisVoice) => `${voice.name} ${voice.voiceURI}`.toLowerCase();
    if (role === "child") {
      return voices.find((voice) => /child|kid|junior|jong|meisje|jongen/.test(lower(voice))) ?? voices[2] ?? fallback;
    }
    if (role === "female") {
      return voices.find((voice) => /female|woman|vrouw|meisje|anna|eva|sara|lotte|femke/.test(lower(voice))) ?? voices[1] ?? fallback;
    }
    if (role === "male") {
      return voices.find((voice) => /male|man|jongen|bram|david|ruben|thomas/.test(lower(voice))) ?? voices[0] ?? fallback;
    }
    return fallback;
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
    setIsPromptSpeaking(false);
  }

  function handleSpeakPrompt(exerciseOverride?: Exercise) {
    const exerciseToSpeak = exerciseOverride ?? currentExercise;
    const linesToSpeak = getSpeakableLines(exerciseToSpeak);
    if (!linesToSpeak.length || !("speechSynthesis" in window)) {
      setClientError("Prompt audio is unavailable in this browser.");
      return;
    }
    cancelPromptPlayback();

    const dutchVoices = getDutchVoices();
    const firstVoice = dutchVoices[0] ?? getDutchVoice();
    const secondVoice = dutchVoices.find((voice) => voice.voiceURI !== firstVoice?.voiceURI) ?? firstVoice ?? null;
    // For single-speaker TTS prefer the second Dutch voice (reported as better quality)
    const soloVoice = dutchVoices.length > 1 ? dutchVoices[1] : firstVoice;
    const isDialogue = linesToSpeak.length > 1;
    const utterances = linesToSpeak.map((line, index) => {
      const utterance = new SpeechSynthesisUtterance(line.text);
      const fallbackVoice = isDialogue ? (index % 2 === 0 ? firstVoice : secondVoice) : soloVoice;
      const selectedVoice = getVoiceByRole(dutchVoices, line.voice, fallbackVoice);
      if (selectedVoice) {
        utterance.voice = selectedVoice;
        utterance.lang = selectedVoice.lang;
      } else {
        utterance.lang = "nl-NL";
        utterance.pitch = index % 2 === 0 ? 0.95 : 1.15;
        utterance.rate = index % 2 === 0 ? 0.98 : 1.03;
      }
      return utterance;
    });

    promptSequenceRef.current = utterances;
    utterances.forEach((utterance, index) => {
      utterance.onstart = () => {
        if (index === 0) {
          setIsPromptSpeaking(true);
        }
      };
      utterance.onend = () => {
        if (index === utterances.length - 1) {
          setIsPromptSpeaking(false);
          promptSequenceRef.current = [];
        }
      };
      utterance.onerror = () => {
        setIsPromptSpeaking(false);
        promptSequenceRef.current = [];
        setClientError("Prompt audio could not be played in this browser.");
      };
      window.speechSynthesis.speak(utterance);
    });
  }

  async function transcribeAudio() {
    if (!audioPreviewUrl) {
      throw new Error("No recorded audio is available for transcription.");
    }
    if (!localWhisperSupported) {
      throw new Error("Speech transcription is not reliable on iPhone yet. Type your answer instead.");
    }
    setIsTranscribing(true);
    try {
      const transcriber = await getWhisperTranscriber();
      const result = await transcriber(audioPreviewUrl, {
        chunk_length_s: 20,
        language: "dutch",
        task: "transcribe"
      });
      const text = result.text.trim();
      setRecognizedText(text);
      setInputText(text);
      return text;
    } finally {
      setIsTranscribing(false);
    }
  }

  function handleAudioChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) {
      clearAudioState();
      return;
    }
    clearAudioState();
    setAudioSourceLabel(file.name);
    setAudioPreviewUrl(URL.createObjectURL(file));
    setClientError("");
    void blobToDataUrl(file).then(setAudioPayload).catch((error: Error) => {
      setClientError(error.message);
    });
  }

  async function handleStartRecording() {
    try {
      clearAudioState();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus") ? "audio/webm;codecs=opus" : "audio/webm";
      const mediaRecorder = new MediaRecorder(stream, { mimeType });
      audioChunksRef.current = [];
      mediaStreamRef.current = stream;
      mediaRecorderRef.current = mediaRecorder;
      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };
      mediaRecorder.onstop = () => {
        const blob = new Blob(audioChunksRef.current, { type: mediaRecorder.mimeType || "audio/webm" });
        const previewUrl = URL.createObjectURL(blob);
        setAudioPreviewUrl(previewUrl);
        setAudioSourceLabel(`recording-${new Date().toISOString()}.webm`);
        void blobToDataUrl(blob).then(setAudioPayload).catch((error: Error) => {
          setClientError(error.message);
        });
        stopMediaTracks();
      };
      mediaRecorder.start();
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

  async function handleAttempt(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const supportsSpokenAnswer = currentExercise.interactionMode === "speak_response";
    let finalInputText = isClozeExercise
      ? clozeTemplate.map((part, index) => `${part}${clozeValues[index] ?? ""}`).join("").trim()
      : inputText;

    if (answerMode === "text" && !finalInputText.trim()) {
      setClientError("Enter a written answer before submitting.");
      return;
    }
    if (answerMode === "audio" && (!supportsSpokenAnswer || !audioPayload)) {
      setClientError("Record or attach audio before submitting.");
      return;
    }

    if (answerMode === "audio" && supportsSpokenAnswer) {
      try {
        finalInputText = (await transcribeAudio()) || inputText;
      } catch (error) {
        setClientError(error instanceof Error ? error.message : "Audio transcription failed.");
        return;
      }
      if (!finalInputText.trim()) {
        setClientError("The speech recognizer did not return usable text. Try again or type the answer.");
        return;
      }
    }

    setBusy(true);
    setClientError("");
    try {
      const response = await fetch(`/api/lessons/${session.id}/attempt`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          exerciseId: currentExercise.id,
          inputText: finalInputText,
          inputAudioUrl: null
        })
      });
      if (!response.ok) {
        const errorData = await response.json().catch(() => null);
        throw new Error(errorData?.error ?? "The lesson server could not grade that answer.");
      }
      const data = await response.json();
      setFeedback(data.feedback);
      setLastSubmittedInput(finalInputText);
    } catch (error) {
      setClientError(error instanceof Error ? error.message : "The lesson server could not grade that answer.");
    } finally {
      setBusy(false);
    }
  }

  async function handleAdvance() {
    setBusy(true);
    setClientError("");
    try {
      const response = await fetch(`/api/lessons/${session.id}/advance`, { method: "POST" });
      if (!response.ok) {
        throw new Error("The lesson server could not move to the next step.");
      }
      const data = await response.json();
      if (data.completed) {
        const dest = data.bandAdvanced
          ? (`/dashboard?band=${encodeURIComponent(data.bandAdvanced)}` as Parameters<typeof router.push>[0])
          : ("/dashboard" as Parameters<typeof router.push>[0]);
        router.push(dest);
        router.refresh();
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
          question: question?.trim() || feedbackQuestion.trim() || "Explain why this was marked wrong."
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

  function renderClozeInput() {
    if (!isClozeExercise) return null;
    return (
      <div className="cloze-card" aria-label="Fill in the blanks">
        {clozeTemplate.map((part, index) => (
          <React.Fragment key={`${currentExercise.id}-blank-${index}`}>
            <span>{part}</span>
            {index < clozeTemplate.length - 1 ? (
              <input
                className="cloze-input"
                value={clozeValues[index] ?? ""}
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
    if (!feedbackEvent.annotatedAnswer) return null;
    return (
      <div className="inline-feedback">
        <div className="small muted">Your sentence with feedback</div>
        <p className="annotated-line">
          {feedbackEvent.annotatedAnswer.spans.map((span, index) => (
            <span key={`${span.text}-${index}`} className={span.status === "issue" ? "annotated-issue" : undefined}>
              {span.text}
              {span.status === "issue" ? (
                <span className="annotation-pop">
                  {span.message}
                  {span.suggestion ? <strong> Try: {span.suggestion}</strong> : null}
                </span>
              ) : null}
            </span>
          ))}
        </p>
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
            <h1 style={{ marginTop: 12 }}>{lesson.title}</h1>
            <p>{lesson.chapterLabel}</p>
          </div>
          <div className="step-dots" aria-label={`Step ${stepLabel}`}>
            {exercises.map((ex, i) => (
              <span
                key={ex.id}
                className={`step-dot${i < session.currentStepIndex ? " done" : i === session.currentStepIndex ? " active" : ""}`}
              />
            ))}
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
              <p className="small">{previousFeedback.hint}</p>
              {previousFeedback.correctionNote ? <p className="small">{previousFeedback.correctionNote}</p> : null}
              <p className="muted small">{previousFeedback.explanation}</p>
            </div>
          </div>
        ) : null}
        <UnitIntroCard lesson={lesson} />
      </section>

      <section className="card stack" data-step={currentExercise.stepType}>
        <div className="row wrap">
          <h2 style={{ textTransform: "capitalize" }}>
            {currentExercise.stepType.replace(/_/g, " ")}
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
          <PassageBlock exercise={previousInputExercise} />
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
        {currentExercise.stepType === "focus_on_form" ? (
          <div className="card" style={{ padding: 12, boxShadow: "none", background: "var(--accent-soft)" }}>
            <p className="small"><strong>Focus on form:</strong> Look back at the target construction from this lesson before answering.</p>
          </div>
        ) : null}
        {(currentExercise.stepType === "focus_on_form" || currentExercise.stepType === "controlled_practice") && previousInputExercise?.passageText ? (
          <div className="card" style={{ padding: 16, boxShadow: "none", background: "var(--panel-strong)" }}>
            <div className="stack">
              <strong>Source text</strong>
              <p className="muted small">Use this text to answer the task.</p>
              <PassageBlock exercise={previousInputExercise} />
            </div>
          </div>
        ) : null}
        {currentExercise.stepType === "controlled_practice" ? (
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
        <form className="stack" onSubmit={handleAttempt}>
          {currentExercise.interactionMode === "speak_response" ? (
            <>
              <div className="row wrap" role="tablist" aria-label="Answer mode">
                <button type="button" className={`button${answerMode === "text" ? "" : " secondary"}`} onClick={() => setAnswerMode("text")} aria-pressed={answerMode === "text"}>
                  Written answer
                </button>
                <button
                  type="button"
                  className={`button${answerMode === "audio" ? "" : " secondary"}`}
                  onClick={() => setAnswerMode("audio")}
                  aria-pressed={answerMode === "audio"}
                  disabled={!localWhisperSupported}
                  title={localWhisperSupported ? undefined : "Use Written answer on iPhone."}
                >
                  Spoken answer
                </button>
              </div>
              {!localWhisperSupported ? (
                <p className="muted small">This is a speaking-practice step, but iPhone speech transcription is not reliable yet. Use Written answer on this device.</p>
              ) : null}
            </>
          ) : null}
          {isClozeExercise ? (
            <label className="field">
              Fill the blank{clozeTemplate.length > 2 ? "s" : ""}
              {renderClozeInput()}
            </label>
          ) : currentExercise.interactionMode !== "speak_response" || answerMode === "text" ? (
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
              <p className="muted small">
                {localWhisperSupported
                  ? "Your recording will be transcribed locally with Whisper before grading. This is basic speech-to-text, not pronunciation scoring."
                  : "iPhone speech transcription is not reliable yet. Use Written answer for this step."}
              </p>
              {audioSourceLabel ? <p className="small">Audio ready: {audioSourceLabel}</p> : null}
              {recognizedText ? <p className="small muted">Transcript used for grading: {recognizedText}</p> : null}
              {audioPreviewUrl ? (
                <audio controls preload="none">
                  <source src={audioPreviewUrl} />
                  Your browser does not support audio playback.
                </audio>
              ) : null}
            </div>
          )}
          {clientError ? <p className="small" style={{ color: "var(--danger)" }}>{clientError}</p> : null}
          <button className="button" type="submit" disabled={busy}>
            {busy || isTranscribing ? "Checking..." : "Submit answer"}
          </button>
        </form>
      </section>

      {feedback ? (
        <section ref={feedbackRef} className={`card feedback${feedback.retryRequested ? " error" : ""}`}>
          <h3>{isCleanSuccess(feedback) ? "✓ Correct" : "Feedback"}</h3>
          {feedback.gradingSource && currentExercise.stepType !== "feedback" && !isCleanSuccess(feedback) ? <p className="small muted">Graded by: {feedback.gradingSource === "anthropic" ? "Anthropic" : "Rule-based fallback"}</p> : null}
          {!isCleanSuccess(feedback) ? <p>{feedback.hint}</p> : null}
          {renderAnnotatedFeedback(feedback)}
          {currentExercise.stepType !== "feedback" && !isCleanSuccess(feedback) ? <p className="small muted">Model: {feedback.modelAnswer}</p> : null}
          {feedback.correctionNote ? <p className="small">{feedback.correctionNote}</p> : null}
          {!isCleanSuccess(feedback) ? <p className="small">{feedback.explanation}</p> : null}
          {feedback.retryRequested ? (
            <div className="feedback-help stack">
              <div className="row wrap">
                <button type="button" className="button secondary" onClick={() => handleExplainFeedback("Explain why this was marked wrong.")} disabled={feedbackHelpBusy}>
                  {feedbackHelpBusy ? "Explaining..." : "Explain this"}
                </button>
              </div>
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
                  placeholder="Ask one question about this feedback"
                  style={{ flex: 1, minWidth: 220, padding: "12px 14px", borderRadius: 14, border: "1px solid var(--border)" }}
                />
                <button type="submit" className="button secondary" disabled={feedbackHelpBusy || !feedbackQuestion.trim()}>
                  Ask
                </button>
              </form>
              {feedbackAnswer ? <p className="small feedback-answer">{feedbackAnswer}</p> : null}
            </div>
          ) : null}
          <div className="row wrap">
            {!isCleanSuccess(feedback) ? <span className="pill">Next action: {feedback.nextAction}</span> : null}
            {!feedback.retryRequested ? (
              <button
                className={`button ${currentExercise.stepType === "reflection" ? "success" : currentExercise.stepType === "transfer" ? "" : "secondary"}`}
                onClick={handleAdvance}
                disabled={busy}
              >
                {currentExercise.stepType === "reflection" ? "Complete lesson" : "Continue"}
              </button>
            ) : null}
          </div>
        </section>
      ) : null}
    </div>
  );
}
