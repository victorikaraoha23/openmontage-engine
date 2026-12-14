"""Caption cue construction from word-level narration timings."""

import re
from dataclasses import dataclass

from openmontage.planner import _split_script

FPS = 30
MAX_WORDS_PER_CUE = 3
MAX_CUE_SECONDS = 2.2
SENTENCE_GAP_SECONDS = 0.55

_TOKEN_RE = re.compile(r"[a-z0-9']+")


@dataclass(frozen=True, slots=True)
class WordTiming:
    text: str
    start_seconds: float
    duration_seconds: float


@dataclass(frozen=True, slots=True)
class SentenceSpan:
    index: int
    start_seconds: float
    end_seconds: float


def _tokens(text: str) -> list[str]:
    return _TOKEN_RE.findall(text.lower())


def sentence_spans(
    script: str,
    word_timings: list[WordTiming],
) -> list[SentenceSpan]:
    """Map narration word timings onto script sentences in order.

    Sentences come from the same splitter the planner uses. Each sentence
    consumes its tokens from the timing stream; when the stream runs out or
    drifts, remaining sentences fall back to proportional placement between
    the last matched word and the end of the narration.
    """
    sentences = _split_script(script)
    if not sentences:
        return []

    tokens_by_sentence = [_tokens(sentence) for sentence in sentences]

    spans: list[SentenceSpan | None] = [None] * len(sentences)
    cursor = 0
    for index, tokens in enumerate(tokens_by_sentence):
        if not tokens or cursor >= len(word_timings):
            continue
        matched = 0
        last_index = cursor
        for offset in range(cursor, len(word_timings)):
            timing = word_timings[offset]
            spoken = _tokens(timing.text)
            if spoken and spoken[0] == tokens[matched]:
                matched += 1
                last_index = offset
                if matched >= len(tokens):
                    break
        if matched == len(tokens):
            start = word_timings[cursor].start_seconds
            end = word_timings[last_index].start_seconds + word_timings[last_index].duration_seconds
            spans[index] = SentenceSpan(index=index, start_seconds=start, end_seconds=end)
            cursor = last_index + 1

    narration_end = (
        word_timings[-1].start_seconds + word_timings[-1].duration_seconds
        if word_timings
        else 0.0
    )

    # Place any unmatched sentences between their matched neighbours.
    for index in range(len(sentences)):
        if spans[index] is not None:
            continue
        previous_end = max(
            (
                span.end_seconds
                for span in spans[:index]
                if span is not None
            ),
            default=0.0,
        )
        following_start = min(
            (
                span.start_seconds
                for span in spans[index + 1 :]
                if span is not None
            ),
            default=narration_end,
        )
        gap = max(0.0, following_start - previous_end)
        start = previous_end + gap * 0.08
        end = start + max(0.5, gap * 0.84)
        spans[index] = SentenceSpan(index=index, start_seconds=start, end_seconds=end)

    return [span for span in spans if span is not None]


def build_caption_cues(
    word_timings: list[WordTiming],
) -> list[dict[str, object]]:
    """Group word timings into short, readable caption cues.

    A cue breaks after MAX_WORDS_PER_CUE words, after a large inter-word gap,
    or when the cue would exceed MAX_CUE_SECONDS. Frame numbers are rounded
    onto the 30 FPS grid.
    """
    cues: list[dict[str, object]] = []
    if not word_timings:
        return cues

    group: list[WordTiming] = []

    def flush() -> None:
        if not group:
            return
        start = round(group[0].start_seconds * FPS)
        last = group[-1]
        end = round((last.start_seconds + last.duration_seconds) * FPS)
        if end > start:
            cues.append({
                "text": " ".join(word.text for word in group),
                "start_frame": start,
                "duration_in_frames": end - start,
            })
        group.clear()

    previous: WordTiming | None = None
    for timing in word_timings:
        if previous is not None:
            gap = timing.start_seconds - (previous.start_seconds + previous.duration_seconds)
            group_seconds = timing.start_seconds - group[0].start_seconds
            if (
                len(group) >= MAX_WORDS_PER_CUE
                or gap > SENTENCE_GAP_SECONDS
                or group_seconds > MAX_CUE_SECONDS
            ):
                flush()
        group.append(timing)
        previous = timing
    flush()

    normalized: list[dict[str, object]] = []
    for cue in cues:
        end = cue["start_frame"] + cue["duration_in_frames"]
        if normalized:
            previous_cue = normalized[-1]
            previous_end = previous_cue["start_frame"] + previous_cue["duration_in_frames"]
            if cue["start_frame"] < previous_end:
                cue["start_frame"] = previous_end
                cue["duration_in_frames"] = max(1, end - previous_end)
        normalized.append(cue)
    return normalized
