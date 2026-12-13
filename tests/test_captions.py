"""Tests for caption cue construction and narration-driven scene timing."""

from openmontage.captions import WordTiming, build_caption_cues, sentence_spans


def _timings(texts_starts: list[tuple[str, float, float]]) -> list[WordTiming]:
    return [WordTiming(text=t, start_seconds=s, duration_seconds=d) for t, s, d in texts_starts]


def test_sentence_spans_map_words_to_sentences_in_order() -> None:
    script = "First sentence here. Second one follows."
    timings = _timings([
        ("First", 0.1, 0.3), ("sentence", 0.4, 0.3), ("here", 0.7, 0.3),
        ("Second", 1.4, 0.4), ("one", 1.8, 0.3), ("follows", 2.1, 0.4),
    ])
    spans = sentence_spans(script, timings)
    assert [round(span.start_seconds, 2) for span in spans] == [0.1, 1.4]
    assert spans[0].end_seconds <= spans[1].start_seconds


def test_sentence_spans_place_unmatched_sentences_between_matched() -> None:
    script = "Matched opener. Mystery middle. Matched closer."
    timings = _timings([
        ("Matched", 0.0, 0.3), ("opener", 0.3, 0.4),
        ("Matched", 2.0, 0.3), ("closer", 2.3, 0.5),
    ])
    spans = sentence_spans(script, timings)
    assert len(spans) == 3
    assert spans[0].start_seconds == 0.0
    assert spans[1].start_seconds >= spans[0].end_seconds
    assert spans[2].start_seconds == 2.0


def test_caption_cues_group_words_and_respect_gaps() -> None:
    timings = _timings([
        ("one", 0.0, 0.2), ("two", 0.25, 0.2), ("three", 0.5, 0.2),
        ("four", 2.0, 0.3),
    ])
    cues = build_caption_cues(timings)
    assert [cue["text"] for cue in cues] == ["one two three", "four"]
    assert cues[0]["start_frame"] == 0
    assert all(cue["duration_in_frames"] >= 1 for cue in cues)


def test_caption_cues_empty_without_timings() -> None:
    assert build_caption_cues([]) == []
