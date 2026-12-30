# @corpan-beyond/engine-input

E5: comprehensible-input selection under coverage gates. A candidate text is
a stream of lexeme ids; it passes when the learner knows at least the gated
fraction of its tokens and it introduces no more distinct unknown lexemes
than the budget. Passing texts rank by what they teach (new lexemes, then
coverage). Deterministic, decision-traced, and every rejection states its
reason. Dial values are versioned policy constants that telemetry
recalibrates; the gate band itself is the corpus-supported pedagogy.
