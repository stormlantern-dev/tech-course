use std::collections::{HashMap, HashSet};

/// How often each word (split on whitespace, lowercased) occurs in `text`.
pub fn word_count(text: &str) -> HashMap<String, usize> {
    let mut counts = HashMap::new();
    for w in text.split_whitespace() {
        *counts.entry(w.to_lowercase()).or_insert(0) += 1;
    }
    counts
}

/// True when some value occurs more than once. Use a HashSet.
pub fn has_duplicates(values: &[i32]) -> bool {
    let mut seen = HashSet::new();
    for v in values {
        if !seen.insert(*v) {
            return true;
        }
    }
    false
}

/// The first char that occurs a second time, scanning from the left.
pub fn first_repeated(s: &str) -> Option<char> {
    let mut seen = HashSet::new();
    s.chars().find(|&c| !seen.insert(c))
}

/// The words grouped by their length in chars, each group in input order.
pub fn index_by_length(words: &[&str]) -> HashMap<usize, Vec<String>> {
    let mut groups = HashMap::new();
    for w in words {
        groups
            .entry(w.chars().count())
            .or_insert(Vec::new())
            .push(w.to_string());
    }
    groups
}
