use std::collections::HashMap;

/// The values, largest first.
pub fn sorted_desc(values: &[i32]) -> Vec<i32> {
    let mut v = values.to_vec();
    v.sort();
    v.reverse();
    v
}

/// Sorts the words shortest first, words of the same length alphabetically.
pub fn by_length(words: &mut [String]) {
    words.sort_by(|a, b| a.len().cmp(&b.len()).then(a.cmp(b)));
}

/// The `n` most frequent words: highest count first, ties alphabetically.
pub fn top_words(counts: &HashMap<String, usize>, n: usize) -> Vec<(String, usize)> {
    let mut v: Vec<(String, usize)> = counts.iter().map(|(w, c)| (w.clone(), *c)).collect();
    v.sort_by(|a, b| b.1.cmp(&a.1).then_with(|| a.0.cmp(&b.0)));
    v.truncate(n);
    v
}

/// Sorts the scores, smallest first.
pub fn sort_scores(scores: &mut [f64]) {
    scores.sort_by(|a, b| a.total_cmp(b));
}
