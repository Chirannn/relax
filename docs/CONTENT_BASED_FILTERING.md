# RELAX — Content-Based Filtering

`ContentBasedEngine` scores track similarity and profile relevance using verified metadata (`artist`, `genre`, `album`, `durationMs`) without fabricating missing BPM or mood features. Every recommendation carries an explainable `explanation` string derived from the highest-contributing signal.
