"use client";

import React, { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { learnerStatusKey, limitFixes } from "@/lib/conversation-ui";
import { formatTermList } from "@/lib/conversation-feedback";
import type { ConversationMessage } from "@/lib/providers/conversation";
import { Exercise, FeedbackEvent, LessonSession, matchesTerm, type ConversationFeedbackDetail } from "@/lib/types";
import { TermChips } from "@/components/term-chips";
import { renderInline } from "@/components/rich-text";

interface Props {
  exercise: Exercise;
  session: LessonSession;
  /** Hand the grade to the lesson and advance; may return a promise that settles when done. */
  onFeedback: (feedback: FeedbackEvent) => void | Promise<void>;
  /** Skip the conversation step entirely (e.g. when speech consent is withheld). */
  onSkip?: () => void;
}

type Status = "idle" | "connecting" | "active" | "done";

export function ConversationPlayer({ exercise, session, onFeedback, onSkip }: Props) {
  const t = useTranslations("conversation");
  const config = exercise.conversationConfig!;
  const [status, setStatus] = useState<Status>("idle");
  // Set when /api/conversation/session returns 403 consent_required (speech
  // consent withheld/revoked) — conversations are audio-only, so we flag + skip.
  const [consentBlocked, setConsentBlocked] = useState(false);
  const [transcript, setTranscript] = useState<ConversationMessage[]>([]);
  const [currentTutorText, setCurrentTutorText] = useState("");
  const [learnerTurns, setLearnerTurns] = useState(0);
  const [grading, setGrading] = useState(false);
  const [error, setError] = useState("");
  const [tutorSpeaking, setTutorSpeaking] = useState(false);
  const [learnerSpeaking, setLearnerSpeaking] = useState(false);
  const [feedbackReady, setFeedbackReady] = useState(false);
  const [continuing, setContinuing] = useState(false);
  const [hintVisible, setHintVisible] = useState(false);
  const [gradeResult, setGradeResult] = useState<{ score: number; communicativeSuccess: boolean; hint: string; explanation: string; correctionNote?: string; detail?: ConversationFeedbackDetail } | null>(null);
  const pendingFeedbackRef = useRef<import("@/lib/types").FeedbackEvent | null>(null);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const dcRef = useRef<RTCDataChannel | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const micTracksRef = useRef<MediaStreamTrack[]>([]);
  const threadRef = useRef<HTMLDivElement | null>(null);
  const learnerTurnsRef = useRef(0);
  const transcriptRef = useRef<ConversationMessage[]>([]);
  const finalResponseDoneRef = useRef(false);
  const finalAudioDrainedRef = useRef(false);
  const finalizingRef = useRef(false);
  const gradeTriggeredRef = useRef(false);
  // Realtime cost reconciliation: the server writes a session-start ESTIMATE row
  // tagged with this id; we accumulate the actual per-modality token usage the
  // Realtime API reports on each response.done, then POST it once the session ends.
  const realtimeSessionIdRef = useRef<string | null>(null);
  const realtimeUsageRef = useRef({ inputTextTokens: 0, inputAudioTokens: 0, outputTextTokens: 0, outputAudioTokens: 0 });
  const finalizeTimerRef = useRef<number | null>(null);
  const hintTimerRef = useRef<number | null>(null);
  const HINT_DELAY_MS = 5000;

  const isDone = status === "done";
  const learnerStatus = learnerStatusKey({ tutorSpeaking, learnerSpeaking });
  const allTargets = exercise.requiredTerms ?? [];
  const [usedTargets, setUsedTargets] = useState<Set<string>>(new Set());
  const suggestion = config.suggestedResponses?.[learnerTurnsRef.current] ?? null;

  function checkTargetsInText(text: string) {
    setUsedTargets(prev => {
      const next = new Set(prev);
      for (const target of allTargets) {
        if (matchesTerm(target, text)) next.add(target);
      }
      return next;
    });
  }

  useEffect(() => {
    threadRef.current?.scrollTo({ top: threadRef.current.scrollHeight, behavior: "smooth" });
  }, [transcript, currentTutorText]);

  useEffect(() => {
    return () => disconnect();
  }, []);

  function clearHintTimer() {
    if (hintTimerRef.current != null) {
      window.clearTimeout(hintTimerRef.current);
      hintTimerRef.current = null;
    }
  }

  function startHintTimer() {
    clearHintTimer();
    hintTimerRef.current = window.setTimeout(() => setHintVisible(true), HINT_DELAY_MS);
  }

  function disconnect() {
    if (finalizeTimerRef.current != null) {
      window.clearTimeout(finalizeTimerRef.current);
      finalizeTimerRef.current = null;
    }
    clearHintTimer();
    dcRef.current?.close();
    pcRef.current?.close();
    streamRef.current?.getTracks().forEach((t) => t.stop());
    micTracksRef.current = [];
    pcRef.current = null;
    dcRef.current = null;
    streamRef.current = null;
  }

  function setMicEnabled(enabled: boolean) {
    for (const track of micTracksRef.current) {
      track.enabled = enabled;
    }
  }

  function resetConversationRuntime() {
    finalResponseDoneRef.current = false;
    finalAudioDrainedRef.current = false;
    finalizingRef.current = false;
    gradeTriggeredRef.current = false;
    realtimeSessionIdRef.current = null;
    realtimeUsageRef.current = { inputTextTokens: 0, inputAudioTokens: 0, outputTextTokens: 0, outputAudioTokens: 0 };
    if (finalizeTimerRef.current != null) {
      window.clearTimeout(finalizeTimerRef.current);
      finalizeTimerRef.current = null;
    }
    clearHintTimer();
    setHintVisible(false);
    setFeedbackReady(false);
  }

  async function reconcileRealtimeUsage() {
    const realtimeSessionId = realtimeSessionIdRef.current;
    const usage = realtimeUsageRef.current;
    const total = usage.inputTextTokens + usage.inputAudioTokens + usage.outputTextTokens + usage.outputAudioTokens;
    if (!realtimeSessionId || total === 0) return;
    try {
      await fetch("/api/conversation/session/reconcile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ realtimeSessionId, usage }),
      });
    } catch {
      // Best-effort: reconciliation only sharpens recorded cost; never block the learner.
    }
  }

  function maybeFinishConversation() {
    if (finalizingRef.current || !finalResponseDoneRef.current || !finalAudioDrainedRef.current) {
      return;
    }
    if (finalizeTimerRef.current != null) {
      return;
    }
    finalizeTimerRef.current = window.setTimeout(() => {
      if (finalizingRef.current) {
        return;
      }
      finalizingRef.current = true;
      setMicEnabled(true);
      setStatus("done");
      disconnect();
      void reconcileRealtimeUsage();
      if (!gradeTriggeredRef.current) {
        gradeTriggeredRef.current = true;
        void gradeConversation();
      }
    }, 2500);
  }

  function sendEvent(obj: Record<string, unknown>) {
    if (dcRef.current?.readyState === "open") {
      dcRef.current.send(JSON.stringify(obj));
    }
  }

  function handleDataChannelMessage(raw: string) {
    let event: Record<string, unknown>;
    try {
      event = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return;
    }

    const type = event.type as string;

    if (type === "response.output_audio_transcript.delta") {
      clearHintTimer();
      setHintVisible(false);
      setMicEnabled(false);
      setCurrentTutorText((prev) => prev + (event.delta as string ?? ""));
      setTutorSpeaking(true);
    }

    if (type === "response.output_audio_transcript.done") {
      const text = event.transcript as string ?? "";
      if (text.trim()) {
        transcriptRef.current = [...transcriptRef.current, { role: "tutor", text: text.trim() }];
        setTranscript([...transcriptRef.current]);
      }
      setCurrentTutorText("");
      setTutorSpeaking(false);
    }

    if (type === "output_audio_buffer.started") {
      setTutorSpeaking(true);
      finalAudioDrainedRef.current = false;
    }

    if (type === "output_audio_buffer.stopped") {
      setTutorSpeaking(false);
      setMicEnabled(true);
      finalAudioDrainedRef.current = true;
      maybeFinishConversation();
      // Learner's turn — start hint countdown
      if (learnerTurnsRef.current < config.turns) {
        startHintTimer();
      }
    }

    if (type === "input_audio_buffer.speech_started") {
      clearHintTimer();
      setHintVisible(false);
      setLearnerSpeaking(true);
    }

    if (type === "input_audio_buffer.speech_stopped") {
      setLearnerSpeaking(false);
    }

    if (type === "conversation.item.input_audio_transcription.completed") {
      const text = event.transcript as string ?? "";
      if (text.trim()) {
        checkTargetsInText(text);
        learnerTurnsRef.current += 1;
        setLearnerTurns(learnerTurnsRef.current);
        transcriptRef.current = [...transcriptRef.current, { role: "learner", text: text.trim() }];
        setTranscript([...transcriptRef.current]);

        if (learnerTurnsRef.current >= config.turns) {
          // The tutor will give a short closing response; we finish after that audio drains.
        }
      }
    }

    if (type === "response.done") {
      // Accumulate ACTUAL token usage for cost reconciliation. Every response
      // (not just the final one) reports usage; the server estimate is replaced
      // by the sum once the session ends.
      const usage = (event.response as { usage?: {
        input_token_details?: { text_tokens?: number; audio_tokens?: number };
        output_token_details?: { text_tokens?: number; audio_tokens?: number };
      } } | undefined)?.usage;
      if (usage) {
        const acc = realtimeUsageRef.current;
        acc.inputTextTokens   += usage.input_token_details?.text_tokens   ?? 0;
        acc.inputAudioTokens  += usage.input_token_details?.audio_tokens  ?? 0;
        acc.outputTextTokens  += usage.output_token_details?.text_tokens  ?? 0;
        acc.outputAudioTokens += usage.output_token_details?.audio_tokens ?? 0;
      }
    }

    if (type === "response.done" && learnerTurnsRef.current >= config.turns) {
      finalResponseDoneRef.current = true;
      maybeFinishConversation();
    }

    if (type === "error") {
      setError(String((event.error as Record<string, unknown>)?.message ?? t("error.realtimeError")));
    }
  }

  async function startConversation() {
    setError("");
    setStatus("connecting");
    resetConversationRuntime();
    // Check speech consent before asking for the microphone. If the check
    // itself fails, carry on: the session route enforces consent anyway.
    const consent = await fetch("/api/consent/speech")
      .then((r) => (r.ok ? (r.json() as Promise<{ granted?: boolean }>) : null))
      .catch(() => null);
    if (consent && consent.granted === false) {
      setConsentBlocked(true);
      setError(t("error.consentRequired"));
      setStatus("idle");
      return;
    }
    // navigator.mediaDevices is only defined in a secure context (HTTPS or
    // localhost). On a LAN IP, in an iframe without permission, or on older /
    // restrictive browsers (notably iOS Safari served over HTTP), it is
    // undefined and the bare property access below throws an opaque
    // "undefined is not an object" error. Pre-flight so the user sees why.
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      const isSecure = typeof window !== "undefined" && window.isSecureContext;
      setError(isSecure ? t("mic.notAvailable") : t("mic.httpsRequired"));
      setStatus("idle");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      streamRef.current = stream;
      micTracksRef.current = stream.getAudioTracks();

      const pc = new RTCPeerConnection();
      pcRef.current = pc;

      const audio = new Audio();
      audio.autoplay = true;
      remoteAudioRef.current = audio;
      pc.ontrack = (e) => {
        audio.srcObject = e.streams[0];
        void audio.play().catch(() => null);
      };

      micTracksRef.current.forEach((track) => pc.addTrack(track, stream));

      const dc = pc.createDataChannel("oai-events");
      dcRef.current = dc;
      dc.onmessage = (e) => handleDataChannelMessage(e.data as string);

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      const res = await fetch("/api/conversation/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ exerciseId: exercise.id, sdpOffer: offer.sdp }),
      });
      if (!res.ok) {
        const e = (await res.json().catch(() => null)) as { errorCode?: string; learnerMessage?: string } | null;
        if (e?.errorCode === "consent_required") setConsentBlocked(true);
        throw new Error(e?.learnerMessage ?? t("error.failedToStart"));
      }
      const { sdpAnswer, sessionConfig, realtimeSessionId } = (await res.json()) as {
        sdpAnswer: string;
        sessionConfig: Record<string, unknown>;
        realtimeSessionId?: string;
      };
      realtimeSessionIdRef.current = realtimeSessionId ?? null;

      await pc.setRemoteDescription({ type: "answer", sdp: sdpAnswer });

      dc.onopen = () => {
        setStatus("active");
        sendEvent({ type: "session.update", session: sessionConfig });
        sendEvent({
          type: "conversation.item.create",
          item: {
            type: "message",
            role: "user",
            content: [{ type: "input_text", text: "Start the conversation now." }],
          },
        });
        sendEvent({ type: "response.create" });
      };
    } catch (e) {
      setError(e instanceof Error ? e.message : t("error.failedToStart"));
      setStatus("idle");
      disconnect();
    }
  }

  async function gradeConversation() {
    setGrading(true);
    setError("");
    try {
      const requiredWords = allTargets;
      const res = await fetch("/api/conversation/grade", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: session.id,
          exerciseId: exercise.id,
          transcript: transcriptRef.current,
          scenario: config.scenario,
          targetGrammarNote: config.targetGrammarNote,
          requiredWords,
        }),
      });
      if (!res.ok) throw new Error((await res.json() as { error: string }).error);
      const { feedback, attempt } = (await res.json()) as { feedback: FeedbackEvent; attempt: { correctnessScore: number; communicativeSuccess: boolean } };
      pendingFeedbackRef.current = feedback;
      setGradeResult({
        score: attempt.correctnessScore,
        communicativeSuccess: attempt.communicativeSuccess,
        hint: feedback.hint,
        explanation: feedback.explanation,
        correctionNote: feedback.correctionNote,
        detail: feedback.conversationFeedback,
      });
      setFeedbackReady(true);
    } catch (e) {
      setFeedbackReady(false);
      setError(e instanceof Error ? e.message : t("error.gradingFailed"));
    } finally {
      setGrading(false);
    }
  }

  function handleRetry() {
    disconnect();
    setStatus("idle");
    setTranscript([]);
    setCurrentTutorText("");
    setLearnerTurns(0);
    setGrading(false);
    setFeedbackReady(false);
    setGradeResult(null);
    setError("");
    setConsentBlocked(false);
    setUsedTargets(new Set());
    pendingFeedbackRef.current = null;
    learnerTurnsRef.current = 0;
    transcriptRef.current = [];
    resetConversationRuntime();
  }

  async function handleContinue() {
    if (!pendingFeedbackRef.current || continuing) return;
    setContinuing(true);
    try {
      await onFeedback(pendingFeedbackRef.current);
    } finally {
      setContinuing(false);
    }
  }

  function scoreLabel(score: number) {
    if (score >= 0.85) return t("score.excellent");
    if (score >= 0.7) return t("score.good");
    if (score >= 0.5) return t("score.partial");
    return t("score.needsWork");
  }

  function scoreColor(score: number) {
    if (score >= 0.7) return "var(--success)";
    if (score >= 0.5) return "#f59e0b";
    return "var(--danger)";
  }

  return (
    <div className="stack" style={{ gap: 14 }}>
      <div className="row between">
        <div className="row" style={{ gap: 8 }}>
          {status === "active" ? (
            <>
              <span style={{ width: 8, height: 8, borderRadius: "50%", background: "var(--success)", display: "inline-block", marginTop: 2 }} />
              <span className="small muted">{t("status.live")}</span>
            </>
          ) : status === "connecting" ? (
            <span className="small muted">{t("status.connecting")}</span>
          ) : status === "done" ? (
            <span className="small muted">{t("status.done")}</span>
          ) : null}
        </div>
        <span className="pill muted" style={{ fontSize: "0.8rem" }}>
          {t("turn", { n: Math.min(learnerTurns + 1, config.turns), total: config.turns })}
        </span>
      </div>

      {allTargets.length > 0 && (
        <TermChips
          terms={allTargets}
          confirmedTerms={[...usedTargets]}
          label={status === "idle" ? t("wordsToUse.idle") : t("wordsToUse.active")}
        />
      )}

      <div
        ref={threadRef}
        style={{ minHeight: 120, maxHeight: 320, overflowY: "auto", display: "flex", flexDirection: "column", gap: 10, padding: 4 }}
      >
        {transcript.map((msg, i) => {
          const isLearner = msg.role === "learner";
          return (
            <div key={i} style={{ display: "flex", justifyContent: isLearner ? "flex-end" : "flex-start" }}>
              <div
                style={{
                  maxWidth: "80%",
                  background: isLearner ? "var(--accent-soft)" : "var(--panel-strong)",
                  border: "1px solid var(--border)",
                  borderRadius: isLearner ? "18px 18px 4px 18px" : "18px 18px 18px 4px",
                  padding: "8px 14px",
                }}
              >
                {!isLearner ? <div className="muted small" style={{ marginBottom: 2 }}>{t("tutor.label")}</div> : null}
                <p style={{ margin: 0, fontSize: "0.95rem" }}>{msg.text}</p>
              </div>
            </div>
          );
        })}
        {currentTutorText ? (
          <div style={{ display: "flex", justifyContent: "flex-start" }}>
            <div
              style={{
                maxWidth: "80%",
                background: "var(--panel-strong)",
                border: "1px solid var(--border)",
                borderRadius: "18px 18px 18px 4px",
                padding: "8px 14px",
              }}
            >
              <div className="muted small" style={{ marginBottom: 2 }}>{t("tutor.label")}</div>
              <p style={{ margin: 0, fontSize: "0.95rem" }}>{currentTutorText}</p>
            </div>
          </div>
        ) : null}
      </div>

      {status === "active" && !isDone && hintVisible ? (
        <div style={{ background: "var(--accent-soft)", borderRadius: 8, padding: "8px 12px" }}>
          <p className="small" style={{ margin: 0 }}>
            <strong>{t("hint.label")}</strong> {suggestion ?? t("defaultHint")}
          </p>
        </div>
      ) : null}


      {status === "active" && (
        <div className="row" style={{ gap: 12 }}>
          <span className="small" style={{ color: tutorSpeaking ? "var(--success)" : "var(--ink-3)" }}>
            {tutorSpeaking ? t("tutor.speaking") : t("tutor.idle")}
          </span>
          {learnerStatus ? (
            <span className="small" style={{ color: learnerSpeaking ? "var(--danger)" : "var(--ink-3)" }}>
              {learnerStatus === "listening" ? t("learner.listening") : t("learner.yourTurn")}
            </span>
          ) : null}
        </div>
      )}

      {status === "idle" && !consentBlocked && (
        <div className="row wrap">
          <button className="button" type="button" onClick={startConversation}>
            {t("button.start")}
          </button>
          {onSkip ? (
            <button type="button" className="button secondary sm" onClick={onSkip}>
              {t("button.skip")}
            </button>
          ) : null}
        </div>
      )}

      {isDone && !grading && !feedbackReady && (
        <button className="button" type="button" onClick={gradeConversation}>
          {t("button.getFeedback")}
        </button>
      )}

      {grading && <p className="small muted">{t("grading")}</p>}

      {feedbackReady && gradeResult && (
        <div className="stack" style={{ gap: 12 }}>
          <div className="card" style={{ padding: "14px 16px", boxShadow: "none", border: `2px solid ${scoreColor(gradeResult.score)}` }}>
            <div className="row between" style={{ marginBottom: 10 }}>
              <strong style={{ fontSize: "1.05rem" }}>{scoreLabel(gradeResult.score)}</strong>
              <span style={{ fontSize: "1.3rem", fontWeight: 700, color: scoreColor(gradeResult.score) }}>
                {Math.round(gradeResult.score * 100)}%
              </span>
            </div>
            <div style={{ height: 6, background: "var(--border)", borderRadius: 3, marginBottom: 10 }}>
              <div style={{ height: 6, borderRadius: 3, background: scoreColor(gradeResult.score), width: `${Math.round(gradeResult.score * 100)}%` }} />
            </div>
            <p className="small" style={{ margin: "0 0 6px" }}>
              {gradeResult.communicativeSuccess ? t("feedback.messageGotThrough") : t("feedback.messageUnclear")}
            </p>
            {gradeResult.detail ? (
              <div className="stack" style={{ gap: 8, marginTop: 8 }}>
                {gradeResult.detail.strength && (
                  <p className="small" style={{ margin: 0 }}>
                    <strong>{t("feedback.didWell")}</strong>{" "}
                    {t("feedback.strengthLine", { quote: gradeResult.detail.strength.quote, why: gradeResult.detail.strength.why })}
                  </p>
                )}
                {gradeResult.detail.fixes.length > 0 ? (
                  <div className="small">
                    <strong>{t("feedback.fixes")}</strong>
                    <ul style={{ margin: "4px 0 0", paddingLeft: 20 }}>
                      {gradeResult.detail.fixes.map((fix) => (
                        <li key={fix.said} style={{ marginBottom: 4 }}>
                          {t("feedback.fixLine", { said: fix.said, better: fix.better })}
                          {fix.rule ? <span className="muted"> {t("feedback.fixRule", { rule: fix.rule })}</span> : null}
                          {fix.fromTutor ? <span className="muted"> {t("feedback.tutorToo")}</span> : null}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <p className="small" style={{ margin: 0 }}>{t("feedback.noFixes")}</p>
                )}
                {gradeResult.detail.missingRequired?.length ? (
                  <p className="small" style={{ margin: 0, color: "var(--danger)" }}>
                    {t("feedback.missingRequired", { terms: formatTermList(gradeResult.detail.missingRequired) })}
                  </p>
                ) : null}
                {gradeResult.detail.stretch && (
                  <p className="small" style={{ margin: 0 }}>
                    <strong>{t("feedback.sayMore")}</strong> {gradeResult.detail.stretch}
                  </p>
                )}
              </div>
            ) : (
              <>
                {gradeResult.hint && !gradeResult.explanation && (
                  <p className="small" style={{ margin: "6px 0 0", color: "var(--ink-2)" }}>
                    <strong>{t("feedback.toImprove")}</strong> {renderInline(gradeResult.hint)}
                  </p>
                )}
                {gradeResult.explanation && (
                  <p className="small" style={{ margin: "8px 0 0", whiteSpace: "pre-wrap" }}>
                    {renderInline(limitFixes(gradeResult.explanation.replace(/\\n/g, "\n")))}
                  </p>
                )}
              </>
            )}
            {gradeResult.correctionNote && (
              <p className="small" style={{ margin: "8px 0 0" }}>
                <strong>{t("feedback.betterVersion")}</strong> <em>{renderInline(gradeResult.correctionNote)}</em>
              </p>
            )}
          </div>
          <div className="row wrap" style={{ gap: 10 }}>
            <button className="button secondary" type="button" onClick={handleRetry}>
              {t("button.tryAgain")}
            </button>
            <button className="button" type="button" onClick={handleContinue} disabled={continuing}>
              {t("button.continue")}
            </button>
          </div>
        </div>
      )}

      {error && <p className="small" style={{ color: "var(--danger)" }}>{error}</p>}
      {consentBlocked ? (
        <div className="row wrap">
          <Link className="button sm" href="/settings#speech-consent">
            {t("button.openSpeechSettings")}
          </Link>
          {onSkip ? (
            <button type="button" className="button secondary sm" onClick={onSkip}>
              {t("button.skip")}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
