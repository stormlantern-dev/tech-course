/// The first word of `s`, or "" when there is none.
pub fn first_word(s: &str) -> &str {
    s.split_whitespace().next().unwrap_or("")
}

/// "Hello, <name>!" for every name, in order.
pub fn greet_all(names: &[String]) -> Vec<String> {
    let mut out = Vec::new();
    for name in names {
        out.push(format!("Hello, {name}!"));
    }
    out
}

/// Appends `suffix` to `word`.
pub fn add_suffix(word: &mut String, suffix: &str) {
    word.push_str(suffix);
}

/// The sum of the words' lengths, in bytes.
pub fn total_length(words: &[String]) -> usize {
    words.iter().map(|w| w.len()).sum()
}
